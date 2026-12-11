#!/usr/bin/env bash
# Deploys StitchFlow to AWS: Lambda + API Gateway + DynamoDB + S3 + CloudFront (+ Bedrock for AI).
# Needs: AWS CLI v2 (configured with `aws configure`), AWS SAM CLI, Node.js 20+.
set -euo pipefail
STACK="${STACK:-stitchflow}"
REGION="${AWS_REGION:-us-east-1}"
BEDROCK_REGION="${BEDROCK_REGION:-us-east-1}"
BEDROCK_MODEL_ID="${BEDROCK_MODEL_ID:-anthropic.claude-opus-5-5}"
cd "$(dirname "$0")/.."

echo "1/4 Building the web app..."
(cd frontend && npm ci && npm run build)

echo "2/4 Building the API..."
sam build --template-file infra/template.yaml

echo "3/4 Deploying stack '$STACK' to $REGION (takes ~5-10 min the first time because of CloudFront)..."
sam deploy --stack-name "$STACK" --region "$REGION" --capabilities CAPABILITY_IAM --resolve-s3 \
  --no-confirm-changeset --no-fail-on-empty-changeset \
  --parameter-overrides "BedrockRegion=$BEDROCK_REGION" "BedrockModelId=$BEDROCK_MODEL_ID"

out() { aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }

echo "4/4 Uploading the web app..."
aws s3 sync frontend/dist "s3://$(out WebBucketName)" --delete --region "$REGION"
aws cloudfront create-invalidation --distribution-id "$(out DistributionId)" --paths '/*' >/dev/null

echo
echo "StitchFlow is live at: $(out AppUrl)"
echo "(First load seeds made-up demo data. Use 'Reset demo' in the app before presenting.)"
