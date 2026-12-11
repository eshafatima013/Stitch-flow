# Windows PowerShell version of scripts/deploy.sh
$ErrorActionPreference = "Stop"
$Stack = if ($env:STACK) { $env:STACK } else { "stitchflow" }
$Region = if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" }
$BedrockRegion = if ($env:BEDROCK_REGION) { $env:BEDROCK_REGION } else { "us-east-1" }
$Model = if ($env:BEDROCK_MODEL_ID) { $env:BEDROCK_MODEL_ID } else { "anthropic.claude-opus-5-5" }
Set-Location (Join-Path $PSScriptRoot "..")

Write-Host "1/4 Building the web app..."
Push-Location frontend; npm ci; npm run build; Pop-Location

Write-Host "2/4 Building the API..."
sam build --template-file infra/template.yaml

Write-Host "3/4 Deploying (5-10 min first time)..."
sam deploy --stack-name $Stack --region $Region --capabilities CAPABILITY_IAM --resolve-s3 --no-confirm-changeset --no-fail-on-empty-changeset --parameter-overrides "BedrockRegion=$BedrockRegion" "BedrockModelId=$Model"

function Out($k) { aws cloudformation describe-stacks --stack-name $Stack --region $Region --query "Stacks[0].Outputs[?OutputKey=='$k'].OutputValue" --output text }

Write-Host "4/4 Uploading the web app..."
aws s3 sync frontend/dist ("s3://" + (Out "WebBucketName")) --delete --region $Region
aws cloudfront create-invalidation --distribution-id (Out "DistributionId") --paths "/*" | Out-Null
Write-Host ""
Write-Host ("StitchFlow is live at: " + (Out "AppUrl"))
