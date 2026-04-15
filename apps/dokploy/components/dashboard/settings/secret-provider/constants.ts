export const SECRET_PROVIDER_TYPES: Array<{
	key: string;
	name: string;
}> = [
	{
		key: "vault",
		name: "HashiCorp Vault",
	},
	{
		key: "aws-secrets-manager",
		name: "AWS Secrets Manager",
	},
];

export const AWS_REGIONS: Array<{
	key: string;
	name: string;
}> = [
	{ key: "us-east-1", name: "US East (N. Virginia)" },
	{ key: "us-east-2", name: "US East (Ohio)" },
	{ key: "us-west-1", name: "US West (N. California)" },
	{ key: "us-west-2", name: "US West (Oregon)" },
	{ key: "af-south-1", name: "Africa (Cape Town)" },
	{ key: "ap-east-1", name: "Asia Pacific (Hong Kong)" },
	{ key: "ap-south-1", name: "Asia Pacific (Mumbai)" },
	{ key: "ap-south-2", name: "Asia Pacific (Hyderabad)" },
	{ key: "ap-southeast-1", name: "Asia Pacific (Singapore)" },
	{ key: "ap-southeast-2", name: "Asia Pacific (Sydney)" },
	{ key: "ap-southeast-3", name: "Asia Pacific (Jakarta)" },
	{ key: "ap-northeast-1", name: "Asia Pacific (Tokyo)" },
	{ key: "ap-northeast-2", name: "Asia Pacific (Seoul)" },
	{ key: "ap-northeast-3", name: "Asia Pacific (Osaka)" },
	{ key: "ca-central-1", name: "Canada (Central)" },
	{ key: "eu-central-1", name: "Europe (Frankfurt)" },
	{ key: "eu-central-2", name: "Europe (Zurich)" },
	{ key: "eu-west-1", name: "Europe (Ireland)" },
	{ key: "eu-west-2", name: "Europe (London)" },
	{ key: "eu-west-3", name: "Europe (Paris)" },
	{ key: "eu-south-1", name: "Europe (Milan)" },
	{ key: "eu-south-2", name: "Europe (Spain)" },
	{ key: "eu-north-1", name: "Europe (Stockholm)" },
	{ key: "me-south-1", name: "Middle East (Bahrain)" },
	{ key: "me-central-1", name: "Middle East (UAE)" },
	{ key: "sa-east-1", name: "South America (São Paulo)" },
];
