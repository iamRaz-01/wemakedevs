#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { ShaadiSeatingStack } from "../lib/shaadi-stack";

const app = new cdk.App();

new ShaadiSeatingStack(app, "ShaadiSeatingStack", {
  description: "Bandhan / Shaadi Seating Solver: API Gateway + OR-Tools Lambda + DynamoDB",
  synthesizer: new cdk.CliCredentialsStackSynthesizer({
    qualifier: "hnb659fds",
  }),
});
