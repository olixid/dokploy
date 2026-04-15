import {
	createSecretProvider,
	findSecretProviderById,
	removeSecretProviderById,
	updateSecretProviderById,
} from "@dokploy/server";
import { db } from "@dokploy/server/db";
import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";
import { createTRPCRouter, withPermission } from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";
import {
	apiCreateSecretProvider,
	apiFindOneSecretProvider,
	apiRemoveSecretProvider,
	apiTestSecretProvider,
	apiUpdateSecretProvider,
	secretProviders,
} from "@/server/db/schema";

export const secretProviderRouter = createTRPCRouter({
	create: withPermission("secretProvider", "create")
		.input(apiCreateSecretProvider)
		.mutation(async ({ input, ctx }) => {
			try {
				const result = await createSecretProvider(
					input,
					ctx.session.activeOrganizationId,
				);
				await audit(ctx, {
					action: "create",
					resourceType: "secretProvider",
					resourceId: result.secretProviderId,
					resourceName: input.name,
				});
				return result;
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Error creating the secret provider",
					cause: error,
				});
			}
		}),
	testConnection: withPermission("secretProvider", "create")
		.input(apiTestSecretProvider)
		.mutation(async ({ input }) => {
			try {
				if (input.providerType === "vault") {
					const endpoint = input.vaultEndpoint;
					const namespace = input.vaultNamespace;

					const headers: Record<string, string> = {};

					if (input.vaultToken) {
						headers["X-Vault-Token"] = input.vaultToken;
					}

					if (namespace) {
						headers["X-Vault-Namespace"] = namespace;
					}

					let token = input.vaultToken;

					if (!token && input.vaultRoleId && input.vaultSecretId) {
						const loginRes = await fetch(
							`${endpoint}/v1/auth/approle/login`,
							{
								method: "POST",
								headers: {
									"Content-Type": "application/json",
									...(namespace
										? { "X-Vault-Namespace": namespace }
										: {}),
								},
								body: JSON.stringify({
									role_id: input.vaultRoleId,
									secret_id: input.vaultSecretId,
								}),
							},
						);

						if (!loginRes.ok) {
							const text = await loginRes.text();
							throw new Error(
								`Vault AppRole login failed (${loginRes.status}): ${text}`,
							);
						}

						const loginData = (await loginRes.json()) as {
							auth?: { client_token?: string };
						};
						token = loginData.auth?.client_token;

						if (!token) {
							throw new Error(
								"Vault AppRole login succeeded but no token was returned",
							);
						}

						headers["X-Vault-Token"] = token;
					}

					const res = await fetch(`${endpoint}/v1/sys/health`, {
						method: "GET",
						headers,
					});

					if (!res.ok) {
						const text = await res.text();
						throw new Error(
							`Vault health check failed (${res.status}): ${text}`,
						);
					}
				} else if (input.providerType === "aws-secrets-manager") {
					const { awsAccessKeyId, awsSecretAccessKey, awsRegion } =
						input;

					if (!awsAccessKeyId || !awsSecretAccessKey || !awsRegion) {
						throw new Error(
							"AWS Access Key ID, Secret Access Key, and Region are required",
						);
					}

					const service = "secretsmanager";
					const host = `${service}.${awsRegion}.amazonaws.com`;
					const now = new Date();
					const amzDate = now
						.toISOString()
						.replace(/[:-]|\.\d{3}/g, "");
					const dateStamp = amzDate.slice(0, 8);

					const body = JSON.stringify({
						MaxResults: 1,
					});

					const canonicalUri = "/";
					const canonicalQuerystring = "";
					const contentType = "application/x-amz-json-1.1";
					const amzTarget =
						"secretsmanager.ListSecrets";

					const canonicalHeaders = [
						`content-type:${contentType}`,
						`host:${host}`,
						`x-amz-date:${amzDate}`,
						`x-amz-target:${amzTarget}`,
					].join("\n");
					const signedHeaders =
						"content-type;host;x-amz-date;x-amz-target";

					const encoder = new TextEncoder();

					const payloadHash = Array.from(
						new Uint8Array(
							await crypto.subtle.digest(
								"SHA-256",
								encoder.encode(body),
							),
						),
					)
						.map((b) => b.toString(16).padStart(2, "0"))
						.join("");

					const canonicalRequest = [
						"POST",
						canonicalUri,
						canonicalQuerystring,
						`${canonicalHeaders}\n`,
						signedHeaders,
						payloadHash,
					].join("\n");

					const algorithm = "AWS4-HMAC-SHA256";
					const credentialScope = `${dateStamp}/${awsRegion}/${service}/aws4_request`;

					const stringToSign = [
						algorithm,
						amzDate,
						credentialScope,
						Array.from(
							new Uint8Array(
								await crypto.subtle.digest(
									"SHA-256",
									encoder.encode(canonicalRequest),
								),
							),
						)
							.map((b) => b.toString(16).padStart(2, "0"))
							.join(""),
					].join("\n");

					const getSignatureKey = async (
						key: string,
						dStamp: string,
						region: string,
						svc: string,
					) => {
						const kDate = await crypto.subtle.sign(
							"HMAC",
							await crypto.subtle.importKey(
								"raw",
								encoder.encode(`AWS4${key}`),
								{ name: "HMAC", hash: "SHA-256" },
								false,
								["sign"],
							),
							encoder.encode(dStamp),
						);
						const kRegion = await crypto.subtle.sign(
							"HMAC",
							await crypto.subtle.importKey(
								"raw",
								kDate,
								{ name: "HMAC", hash: "SHA-256" },
								false,
								["sign"],
							),
							encoder.encode(region),
						);
						const kService = await crypto.subtle.sign(
							"HMAC",
							await crypto.subtle.importKey(
								"raw",
								kRegion,
								{ name: "HMAC", hash: "SHA-256" },
								false,
								["sign"],
							),
							encoder.encode(svc),
						);
						return crypto.subtle.sign(
							"HMAC",
							await crypto.subtle.importKey(
								"raw",
								kService,
								{ name: "HMAC", hash: "SHA-256" },
								false,
								["sign"],
							),
							encoder.encode("aws4_request"),
						);
					};

					const signingKey = await getSignatureKey(
						awsSecretAccessKey,
						dateStamp,
						awsRegion,
						service,
					);

					const signature = Array.from(
						new Uint8Array(
							await crypto.subtle.sign(
								"HMAC",
								await crypto.subtle.importKey(
									"raw",
									signingKey,
									{ name: "HMAC", hash: "SHA-256" },
									false,
									["sign"],
								),
								encoder.encode(stringToSign),
							),
						),
					)
						.map((b) => b.toString(16).padStart(2, "0"))
						.join("");

					const authorizationHeader = `${algorithm} Credential=${awsAccessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

					const res = await fetch(`https://${host}`, {
						method: "POST",
						headers: {
							"Content-Type": contentType,
							"X-Amz-Date": amzDate,
							"X-Amz-Target": amzTarget,
							Authorization: authorizationHeader,
						},
						body,
					});

					if (!res.ok) {
						const text = await res.text();
						throw new Error(
							`AWS Secrets Manager connection failed (${res.status}): ${text}`,
						);
					}
				}
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						error instanceof Error
							? error.message
							: "Error connecting to secret provider",
					cause: error,
				});
			}
		}),
	one: withPermission("secretProvider", "read")
		.input(apiFindOneSecretProvider)
		.query(async ({ input, ctx }) => {
			const secretProvider = await findSecretProviderById(
				input.secretProviderId,
			);
			if (
				secretProvider.organizationId !==
				ctx.session.activeOrganizationId
			) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message:
						"You are not allowed to access this secret provider",
				});
			}
			return secretProvider;
		}),
	all: withPermission("secretProvider", "read").query(async ({ ctx }) => {
		return await db.query.secretProviders.findMany({
			where: eq(
				secretProviders.organizationId,
				ctx.session.activeOrganizationId,
			),
			orderBy: [desc(secretProviders.createdAt)],
		});
	}),
	remove: withPermission("secretProvider", "delete")
		.input(apiRemoveSecretProvider)
		.mutation(async ({ input, ctx }) => {
			try {
				const secretProvider = await findSecretProviderById(
					input.secretProviderId,
				);

				if (
					secretProvider.organizationId !==
					ctx.session.activeOrganizationId
				) {
					throw new TRPCError({
						code: "UNAUTHORIZED",
						message:
							"You are not allowed to delete this secret provider",
					});
				}
				const result = await removeSecretProviderById(
					input.secretProviderId,
					ctx.session.activeOrganizationId,
				);
				await audit(ctx, {
					action: "delete",
					resourceType: "secretProvider",
					resourceId: input.secretProviderId,
					resourceName: secretProvider.name,
				});
				return result;
			} catch (error) {
				throw error;
			}
		}),
	update: withPermission("secretProvider", "create")
		.input(apiUpdateSecretProvider)
		.mutation(async ({ input, ctx }) => {
			try {
				const secretProvider = await findSecretProviderById(
					input.secretProviderId,
				);
				if (
					secretProvider.organizationId !==
					ctx.session.activeOrganizationId
				) {
					throw new TRPCError({
						code: "UNAUTHORIZED",
						message:
							"You are not allowed to update this secret provider",
					});
				}
				const result = await updateSecretProviderById(
					input.secretProviderId,
					{
						...input,
						organizationId: ctx.session.activeOrganizationId,
					},
				);
				await audit(ctx, {
					action: "update",
					resourceType: "secretProvider",
					resourceId: input.secretProviderId,
					resourceName: input.name,
				});
				return result;
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						error instanceof Error
							? error.message
							: "Error updating the secret provider",
					cause: error,
				});
			}
		}),
});
