import { relations } from "drizzle-orm";
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { nanoid } from "nanoid";
import { z } from "zod";
import { organization } from "./account";

export const secretProviderType = ["vault", "aws-secrets-manager"] as const;

export const secretProviders = pgTable("secret_provider", {
	secretProviderId: text("secretProviderId")
		.notNull()
		.primaryKey()
		.$defaultFn(() => nanoid()),
	name: text("name").notNull(),
	providerType: text("providerType", {
		enum: secretProviderType,
	}).notNull(),
	// HashiCorp Vault fields
	vaultEndpoint: text("vaultEndpoint"),
	vaultToken: text("vaultToken"),
	vaultRoleId: text("vaultRoleId"),
	vaultSecretId: text("vaultSecretId"),
	vaultNamespace: text("vaultNamespace"),
	// AWS Secrets Manager fields
	awsAccessKeyId: text("awsAccessKeyId"),
	awsSecretAccessKey: text("awsSecretAccessKey"),
	awsRegion: text("awsRegion"),
	// Common
	organizationId: text("organizationId")
		.notNull()
		.references(() => organization.id, { onDelete: "cascade" }),
	createdAt: timestamp("createdAt").notNull().defaultNow(),
});

export const secretProvidersRelations = relations(
	secretProviders,
	({ one }) => ({
		organization: one(organization, {
			fields: [secretProviders.organizationId],
			references: [organization.id],
		}),
	}),
);

const createSchema = createInsertSchema(secretProviders, {
	secretProviderId: z.string(),
	name: z.string().min(1),
	providerType: z.enum(secretProviderType),
	vaultEndpoint: z.string().optional(),
	vaultToken: z.string().optional(),
	vaultRoleId: z.string().optional(),
	vaultSecretId: z.string().optional(),
	vaultNamespace: z.string().optional(),
	awsAccessKeyId: z.string().optional(),
	awsSecretAccessKey: z.string().optional(),
	awsRegion: z.string().optional(),
});

export const apiCreateSecretProvider = createSchema
	.pick({
		name: true,
		providerType: true,
		vaultEndpoint: true,
		vaultToken: true,
		vaultRoleId: true,
		vaultSecretId: true,
		vaultNamespace: true,
		awsAccessKeyId: true,
		awsSecretAccessKey: true,
		awsRegion: true,
	})
	.required({ name: true, providerType: true })
	.refine(
		(data) => {
			if (data.providerType === "vault") {
				return !!data.vaultEndpoint && (!!data.vaultToken || (!!data.vaultRoleId && !!data.vaultSecretId));
			}
			if (data.providerType === "aws-secrets-manager") {
				return !!data.awsAccessKeyId && !!data.awsSecretAccessKey && !!data.awsRegion;
			}
			return false;
		},
		{
			message:
				"Missing required fields for the selected provider type",
		},
	);

export const apiFindOneSecretProvider = z.object({
	secretProviderId: z.string().min(1),
});

export const apiRemoveSecretProvider = createSchema
	.pick({
		secretProviderId: true,
	})
	.required();

export const apiUpdateSecretProvider = createSchema
	.pick({
		name: true,
		providerType: true,
		secretProviderId: true,
		vaultEndpoint: true,
		vaultToken: true,
		vaultRoleId: true,
		vaultSecretId: true,
		vaultNamespace: true,
		awsAccessKeyId: true,
		awsSecretAccessKey: true,
		awsRegion: true,
	})
	.required({ name: true, providerType: true, secretProviderId: true })
	.refine(
		(data) => {
			if (data.providerType === "vault") {
				return !!data.vaultEndpoint && (!!data.vaultToken || (!!data.vaultRoleId && !!data.vaultSecretId));
			}
			if (data.providerType === "aws-secrets-manager") {
				return !!data.awsAccessKeyId && !!data.awsSecretAccessKey && !!data.awsRegion;
			}
			return false;
		},
		{
			message:
				"Missing required fields for the selected provider type",
		},
	);

export const apiTestSecretProvider = apiCreateSecretProvider;
