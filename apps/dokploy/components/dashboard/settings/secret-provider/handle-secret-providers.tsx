import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { PenBoxIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { AlertBlock } from "@/components/shared/alert-block";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { api } from "@/utils/api";
import { AWS_REGIONS, SECRET_PROVIDER_TYPES } from "./constants";

const addSecretProvider = z
	.object({
		name: z.string().min(1, "Name is required"),
		providerType: z.enum(["vault", "aws-secrets-manager"], {
			required_error: "Provider type is required",
		}),
		vaultEndpoint: z.string().optional(),
		vaultToken: z.string().optional(),
		vaultRoleId: z.string().optional(),
		vaultSecretId: z.string().optional(),
		vaultNamespace: z.string().optional(),
		awsAccessKeyId: z.string().optional(),
		awsSecretAccessKey: z.string().optional(),
		awsRegion: z.string().optional(),
	})
	.refine(
		(data) => {
			if (data.providerType === "vault") {
				return (
					!!data.vaultEndpoint &&
					(!!data.vaultToken ||
						(!!data.vaultRoleId && !!data.vaultSecretId))
				);
			}
			if (data.providerType === "aws-secrets-manager") {
				return (
					!!data.awsAccessKeyId &&
					!!data.awsSecretAccessKey &&
					!!data.awsRegion
				);
			}
			return false;
		},
		{
			message: "Missing required fields for the selected provider type",
			path: ["providerType"],
		},
	);

type AddSecretProvider = z.infer<typeof addSecretProvider>;

interface Props {
	secretProviderId?: string;
}

export const HandleSecretProviders = ({ secretProviderId }: Props) => {
	const [open, setOpen] = useState(false);
	const utils = api.useUtils();

	const { mutateAsync, isError, error, isPending } = secretProviderId
		? api.secretProvider.update.useMutation()
		: api.secretProvider.create.useMutation();

	const { data: secretProvider } = api.secretProvider.one.useQuery(
		{
			secretProviderId: secretProviderId || "",
		},
		{
			enabled: !!secretProviderId,
			refetchOnWindowFocus: false,
		},
	);

	const {
		mutateAsync: testConnection,
		isPending: isPendingConnection,
		error: connectionError,
		isError: isErrorConnection,
	} = api.secretProvider.testConnection.useMutation();

	const form = useForm<AddSecretProvider>({
		defaultValues: {
			name: "",
			providerType: "vault",
			vaultEndpoint: "",
			vaultToken: "",
			vaultRoleId: "",
			vaultSecretId: "",
			vaultNamespace: "",
			awsAccessKeyId: "",
			awsSecretAccessKey: "",
			awsRegion: "",
		},
		resolver: zodResolver(addSecretProvider),
	});

	const providerType = form.watch("providerType");

	useEffect(() => {
		if (secretProvider) {
			form.reset({
				name: secretProvider.name,
				providerType: secretProvider.providerType,
				vaultEndpoint: secretProvider.vaultEndpoint || "",
				vaultToken: secretProvider.vaultToken || "",
				vaultRoleId: secretProvider.vaultRoleId || "",
				vaultSecretId: secretProvider.vaultSecretId || "",
				vaultNamespace: secretProvider.vaultNamespace || "",
				awsAccessKeyId: secretProvider.awsAccessKeyId || "",
				awsSecretAccessKey: secretProvider.awsSecretAccessKey || "",
				awsRegion: secretProvider.awsRegion || "",
			});
		} else {
			form.reset();
		}
	}, [form, form.reset, form.formState.isSubmitSuccessful, secretProvider]);

	const onSubmit = async (data: AddSecretProvider) => {
		await mutateAsync({
			name: data.name,
			providerType: data.providerType,
			vaultEndpoint: data.vaultEndpoint || undefined,
			vaultToken: data.vaultToken || undefined,
			vaultRoleId: data.vaultRoleId || undefined,
			vaultSecretId: data.vaultSecretId || undefined,
			vaultNamespace: data.vaultNamespace || undefined,
			awsAccessKeyId: data.awsAccessKeyId || undefined,
			awsSecretAccessKey: data.awsSecretAccessKey || undefined,
			awsRegion: data.awsRegion || undefined,
			secretProviderId: secretProviderId || "",
		})
			.then(async () => {
				toast.success(
					`Secret Provider ${secretProviderId ? "Updated" : "Created"}`,
				);
				await utils.secretProvider.all.invalidate();
				if (secretProviderId) {
					await utils.secretProvider.one.invalidate({
						secretProviderId,
					});
				}
				setOpen(false);
			})
			.catch((e) => {
				toast.error(
					`Error ${secretProviderId ? "Updating" : "Creating"} the Secret Provider`,
					{
						description: e.message,
					},
				);
			});
	};

	const handleTestConnection = async () => {
		const data = form.getValues();

		const result = await form.trigger();
		if (!result) {
			const errors = form.formState.errors;
			const errorFields = Object.entries(errors)
				.map(([field, error]) => `${field}: ${error?.message}`)
				.filter(Boolean)
				.join("\n");

			toast.error("Please fill all required fields", {
				description: errorFields,
			});
			return;
		}

		await testConnection({
			name: data.name,
			providerType: data.providerType,
			vaultEndpoint: data.vaultEndpoint || undefined,
			vaultToken: data.vaultToken || undefined,
			vaultRoleId: data.vaultRoleId || undefined,
			vaultSecretId: data.vaultSecretId || undefined,
			vaultNamespace: data.vaultNamespace || undefined,
			awsAccessKeyId: data.awsAccessKeyId || undefined,
			awsSecretAccessKey: data.awsSecretAccessKey || undefined,
			awsRegion: data.awsRegion || undefined,
		})
			.then(() => {
				toast.success("Connection Success");
			})
			.catch((e) => {
				toast.error("Error connecting to secret provider", {
					description: e.message,
				});
			});
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger className="" asChild>
				{secretProviderId ? (
					<Button
						variant="ghost"
						size="icon"
						className="group hover:bg-blue-500/10 "
					>
						<PenBoxIcon className="size-3.5  text-primary group-hover:text-blue-500" />
					</Button>
				) : (
					<Button className="cursor-pointer space-x-3">
						<PlusIcon className="h-4 w-4" />
						Add Provider
					</Button>
				)}
			</DialogTrigger>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>
						{secretProviderId ? "Update" : "Add"} Secret Provider
					</DialogTitle>
					<DialogDescription>
						Connect an external secret manager to reference secrets
						in your application environment variables.
					</DialogDescription>
				</DialogHeader>
				{(isError || isErrorConnection) && (
					<AlertBlock type="error" className="w-full">
						{connectionError?.message || error?.message}
					</AlertBlock>
				)}

				<Form {...form}>
					<form
						id="hook-form-secret-provider-add"
						onSubmit={form.handleSubmit(onSubmit)}
						className="grid w-full gap-4 "
					>
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => {
								return (
									<FormItem>
										<FormLabel>Name</FormLabel>
										<FormControl>
											<Input
												placeholder={
													"Production Vault"
												}
												{...field}
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								);
							}}
						/>
						<FormField
							control={form.control}
							name="providerType"
							render={({ field }) => {
								return (
									<FormItem>
										<FormLabel>Provider Type</FormLabel>
										<FormControl>
											<Select
												onValueChange={field.onChange}
												defaultValue={field.value}
												value={field.value}
											>
												<FormControl>
													<SelectTrigger>
														<SelectValue placeholder="Select a provider type" />
													</SelectTrigger>
												</FormControl>
												<SelectContent>
													{SECRET_PROVIDER_TYPES.map(
														(p) => (
															<SelectItem
																key={p.key}
																value={p.key}
															>
																{p.name}
															</SelectItem>
														),
													)}
												</SelectContent>
											</Select>
										</FormControl>
										<FormMessage />
									</FormItem>
								);
							}}
						/>

						{providerType === "vault" && (
							<>
								<FormField
									control={form.control}
									name="vaultEndpoint"
									render={({ field }) => (
										<FormItem>
											<FormLabel>
												Vault Endpoint
											</FormLabel>
											<FormControl>
												<Input
													placeholder="https://vault.example.com:8200"
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="vaultToken"
									render={({ field }) => (
										<FormItem>
											<FormLabel>
												Vault Token (or use AppRole
												below)
											</FormLabel>
											<FormControl>
												<Input
													placeholder="hvs.xxxxx"
													type="password"
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="vaultRoleId"
									render={({ field }) => (
										<FormItem>
											<FormLabel>
												AppRole Role ID (Optional)
											</FormLabel>
											<FormControl>
												<Input
													placeholder="role-id"
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="vaultSecretId"
									render={({ field }) => (
										<FormItem>
											<FormLabel>
												AppRole Secret ID (Optional)
											</FormLabel>
											<FormControl>
												<Input
													placeholder="secret-id"
													type="password"
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="vaultNamespace"
									render={({ field }) => (
										<FormItem>
											<FormLabel>
												Namespace (Optional)
											</FormLabel>
											<FormControl>
												<Input
													placeholder="admin"
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
							</>
						)}

						{providerType === "aws-secrets-manager" && (
							<>
								<FormField
									control={form.control}
									name="awsAccessKeyId"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Access Key ID</FormLabel>
											<FormControl>
												<Input
													placeholder="AKIAIOSFODNN7EXAMPLE"
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="awsSecretAccessKey"
									render={({ field }) => (
										<FormItem>
											<FormLabel>
												Secret Access Key
											</FormLabel>
											<FormControl>
												<Input
													placeholder="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
													type="password"
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="awsRegion"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Region</FormLabel>
											<FormControl>
												<Select
													onValueChange={
														field.onChange
													}
													defaultValue={field.value}
													value={field.value}
												>
													<FormControl>
														<SelectTrigger>
															<SelectValue placeholder="Select a region" />
														</SelectTrigger>
													</FormControl>
													<SelectContent>
														{AWS_REGIONS.map(
															(r) => (
																<SelectItem
																	key={r.key}
																	value={
																		r.key
																	}
																>
																	{r.name}
																</SelectItem>
															),
														)}
													</SelectContent>
												</Select>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
							</>
						)}
					</form>

					<DialogFooter className="flex w-full !justify-between gap-4">
						<Button
							isLoading={isPendingConnection}
							type="button"
							variant="secondary"
							onClick={async () => {
								await handleTestConnection();
							}}
						>
							Test connection
						</Button>
						<Button
							isLoading={isPending}
							form="hook-form-secret-provider-add"
							type="submit"
						>
							{secretProviderId ? "Update" : "Create"}
						</Button>
					</DialogFooter>
				</Form>
			</DialogContent>
		</Dialog>
	);
};
