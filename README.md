# Welcome to your CDK TypeScript project

This is a blank project for CDK development with TypeScript.

The `cdk.json` file tells the CDK Toolkit how to execute your app.

## Run the site locally

Run `npm run local` and open <http://127.0.0.1:8000>. Python 3 is required;
AWS credentials are not. The local server supplies sample events, champions,
objectives and key results. It is read-only: adding, updating, deleting and
uploading are not supported. The deployed site continues to use its AWS APIs.

## Useful commands

* `npm run build`   type-check the project
* `npm run watch`   watch for changes and type-check
* `npm run test`    perform the jest unit tests
* `npx cdk deploy`  deploy this stack to your default AWS account/region
* `npx cdk diff`    compare deployed stack with current state
* `npx cdk synth`   emits the synthesized CloudFormation template
