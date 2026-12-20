import * as path from "node:path";
import * as cdk from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import { Construct } from "constructs";

export class ShaadiSeatingStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const apiAuthTokenParam = new cdk.CfnParameter(this, "ApiAuthToken", {
      type: "String",
      noEcho: true,
      default: "",
      description: "Shared Bearer token protecting state-changing API endpoints",
    });

    // 1. Single-table DynamoDB store (PK = EVENT#<id>, SK = META | GUEST#<id> | PLAN#<id>)
    const table = new dynamodb.Table(this, "ShaadiSeatingTable", {
      partitionKey: { name: "PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "SK", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // 2. Python 3.12 Container-Image Lambda bundled with Google OR-Tools + /backend handlers
    const solverLogGroup = new logs.LogGroup(this, "SolverLambdaLogGroup", {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const solverLambda = new lambda.DockerImageFunction(this, "ShaadiSolverLambda", {
      code: lambda.DockerImageCode.fromImageAsset(path.resolve(__dirname, "../.."), {
        file: "backend/Dockerfile",
        exclude: [
          ".git",
          "**/node_modules",
          "**/.venv",
          "**/__pycache__",
          "**/.pytest_cache",
          "**/cdk.out",
          "**/dist",
          "infra",
          "web/src",
          "web/public",
          "web/.env",
          "docs",
          ".github",
          "README.md",
          "amplify.yml",
          "*.zip",
        ],
      }),
      architecture: lambda.Architecture.X86_64,
      memorySize: 2048,
      timeout: cdk.Duration.seconds(30),
      logGroup: solverLogGroup,
      environment: {
        STORAGE_BACKEND: "dynamodb",
        TABLE_NAME: table.tableName,
        SEED_EVENT_PATH: "/var/task/seed/event.json",
        SEED_PLAN_PATH: "/var/task/seed/solved-plan.json",
        API_AUTH_TOKEN: apiAuthTokenParam.valueAsString,
      },
    });

    table.grantReadWriteData(solverLambda);

    // 3. HTTP API Gateway with CORS and throttling sized for 10-concurrency Lambda quota
    const integration = new HttpLambdaIntegration("SolverLambdaIntegration", solverLambda);

    const httpApi = new apigwv2.HttpApi(this, "ShaadiHttpApi", {
      apiName: "shaadi-seating-solver-api",
      createDefaultStage: false,
      corsPreflight: {
        allowOrigins: ["*"],
        allowMethods: [apigwv2.CorsHttpMethod.ANY],
        allowHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
      },
    });

    new apigwv2.HttpStage(this, "ShaadiHttpApiDefaultStage", {
      httpApi,
      stageName: "$default",
      autoDeploy: true,
      throttle: {
        rateLimit: 5,
        burstLimit: 10,
      },
    });

    const routes: Array<{ path: string; methods: apigwv2.HttpMethod[] }> = [
      { path: "/health", methods: [apigwv2.HttpMethod.GET] },
      { path: "/api/validate", methods: [apigwv2.HttpMethod.POST] },
      { path: "/api/events/{eventId}", methods: [apigwv2.HttpMethod.GET] },
      { path: "/api/events/{eventId}/validate", methods: [apigwv2.HttpMethod.POST] },
      { path: "/api/events/{eventId}/solve", methods: [apigwv2.HttpMethod.POST] },
      {
        path: "/api/events/{eventId}/score",
        methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST],
      },
      { path: "/api/events/{eventId}/publish", methods: [apigwv2.HttpMethod.POST] },
      {
        path: "/api/events/{eventId}/plans/{planId}/publish",
        methods: [apigwv2.HttpMethod.POST],
      },
      { path: "/api/events/{eventId}/rsvp", methods: [apigwv2.HttpMethod.POST] },
      { path: "/api/events/{eventId}/rsvp/late", methods: [apigwv2.HttpMethod.POST] },
      { path: "/api/events/{eventId}/plans/{planId}", methods: [apigwv2.HttpMethod.GET] },
      {
        path: "/api/events/{eventId}/guests/{guestId}/pin",
        methods: [apigwv2.HttpMethod.PATCH],
      },
      {
        path: "/api/events/{eventId}/guests/{guestId}/rsvp",
        methods: [apigwv2.HttpMethod.PATCH],
      },
      { path: "/api/events/{eventId}/reset", methods: [apigwv2.HttpMethod.POST] },
    ];

    for (const r of routes) {
      httpApi.addRoutes({
        path: r.path,
        methods: r.methods,
        integration,
      });
    }

    new cdk.CfnOutput(this, "ApiUrl", {
      value: httpApi.apiEndpoint,
      description: "Base URL for Shaadi Seating Solver HTTP API",
    });
    new cdk.CfnOutput(this, "DynamoTableName", {
      value: table.tableName,
      description: "Single-table DynamoDB table name",
    });
    new cdk.CfnOutput(this, "SolverLambdaName", {
      value: solverLambda.functionName,
      description: "Container-image Lambda function running OR-Tools CP-SAT",
    });
  }
}
