<#
.SYNOPSIS
  Three-phase fail-fast setup for Bandhan GitHub OIDC CI/CD least-privilege IAM roles and stack migration.
  DO NOT RUN without explicit approval.

.EXAMPLE
  .\setup-github-oidc-roles.ps1 -Phase Phase1-ExecutionRole
  .\setup-github-oidc-roles.ps1 -Phase Phase2-MigrateStack
  .\setup-github-oidc-roles.ps1 -Phase Phase3-GitHubRoles
#>
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("Phase1-ExecutionRole", "Phase2-MigrateStack", "Phase3-GitHubRoles")]
  [string]$Phase,

  [string]$Profile = "bandhan",
  [string]$Region = "ap-south-1",
  [string]$StackName = "ShaadiSeatingStack",
  [string]$AccountId = "300877427795"
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$IamDir = (Resolve-Path (Join-Path $PSScriptRoot "..\iam")).Path
$InfraDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$BoundaryName = "BandhanDeploymentBoundary"
$BoundaryArn = "arn:aws:iam::${AccountId}:policy/${BoundaryName}"
$CfnExecRoleName = "BandhanCfnExecutionRole"
$CfnExecRoleArn = "arn:aws:iam::${AccountId}:role/${CfnExecRoleName}"
$PlanRoleName = "BandhanGitHubPlanRole"
$DeployRoleName = "BandhanGitHubDeployRole"

function Invoke-Checked {
  param(
    [Parameter(Mandatory = $true)][string]$Description,
    [Parameter(Mandatory = $true)][scriptblock]$Command
  )
  $output = & $Command
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed ($Description) with exit code $LASTEXITCODE."
  }
  return $output
}

function Test-IamEntityExists {
  param(
    [Parameter(Mandatory = $true)][ValidateSet("role", "policy")][string]$Kind,
    [Parameter(Mandatory = $true)][string]$Identifier
  )
  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    if ($Kind -eq "role") {
      $out = & aws iam get-role --role-name $Identifier --profile $Profile --output json 2>&1
    } else {
      $out = & aws iam get-policy --policy-arn $Identifier --profile $Profile --output json 2>&1
    }
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prevPref
  }
  if ($code -eq 0) {
    return $true
  }
  $text = ($out | Out-String)
  if ($text -match "NoSuchEntity") {
    return $false
  }
  throw "Unexpected AWS IAM error checking $Kind '$Identifier' (exit $code): $text"
}

function Assert-VerifiedAwsContext {
  $identityJson = Invoke-Checked -Description "aws sts get-caller-identity" -Command {
    aws sts get-caller-identity --profile $Profile --region $Region --output json
  }
  $identity = $identityJson | ConvertFrom-Json
  if ($identity.Account -ne $AccountId) {
    throw "Authenticated AWS account '$($identity.Account)' does not match expected '$AccountId'."
  }
  if ($identity.Arn -like "*:root") {
    throw "Refusing to run with AWS root identity '$($identity.Arn)'. Use a non-root IAM identity."
  }
  $configuredRegion = (Invoke-Checked -Description "aws configure get region" -Command {
    aws configure get region --profile $Profile
  }).Trim()
  if ($configuredRegion -and ($configuredRegion -ne $Region)) {
    throw "Profile '$Profile' default region '$configuredRegion' does not match target '$Region'."
  }
  Write-Host "Verified AWS context: Account=$($identity.Account), Region=$Region, Caller=$($identity.Arn)" -ForegroundColor Green
}

Assert-VerifiedAwsContext

switch ($Phase) {
  "Phase1-ExecutionRole" {
    Write-Host "=== Phase 1: Permissions Boundary, BandhanCfnExecutionRole & Stack Protections ===" -ForegroundColor Cyan

    $boundaryExists = Test-IamEntityExists -Kind "policy" -Identifier $BoundaryArn
    if (-not $boundaryExists) {
      Invoke-Checked -Description "create BandhanDeploymentBoundary" -Command {
        aws iam create-policy `
          --policy-name $BoundaryName `
          --policy-document "file://$IamDir\bandhan-permissions-boundary.json" `
          --description "Permissions boundary for Bandhan CI/CD and CloudFormation execution roles" `
          --profile $Profile | Out-Null
      } | Out-Null
    } else {
      $versionsJson = Invoke-Checked -Description "list policy versions" -Command {
        aws iam list-policy-versions --policy-arn $BoundaryArn --profile $Profile --output json
      }
      $versions = ($versionsJson | ConvertFrom-Json).Versions
      if ($versions.Count -ge 5) {
        $oldestNonDefault = $versions | Where-Object { -not $_.IsDefaultVersion } | Sort-Object CreateDate | Select-Object -First 1
        if ($oldestNonDefault) {
          Invoke-Checked -Description "delete oldest boundary policy version" -Command {
            aws iam delete-policy-version --policy-arn $BoundaryArn --version-id $oldestNonDefault.VersionId --profile $Profile
          } | Out-Null
        }
      }
      Invoke-Checked -Description "create new default boundary version" -Command {
        aws iam create-policy-version `
          --policy-arn $BoundaryArn `
          --policy-document "file://$IamDir\bandhan-permissions-boundary.json" `
          --set-as-default `
          --profile $Profile | Out-Null
      } | Out-Null
    }

    $cfnRoleExists = Test-IamEntityExists -Kind "role" -Identifier $CfnExecRoleName
    if (-not $cfnRoleExists) {
      Invoke-Checked -Description "create $CfnExecRoleName" -Command {
        aws iam create-role `
          --role-name $CfnExecRoleName `
          --assume-role-policy-document "file://$IamDir\cfn-exec-trust-policy.json" `
          --permissions-boundary $BoundaryArn `
          --description "Restricted CloudFormation execution role for ShaadiSeatingStack" `
          --profile $Profile | Out-Null
      } | Out-Null
    } else {
      Invoke-Checked -Description "update $CfnExecRoleName trust policy" -Command {
        aws iam update-assume-role-policy `
          --role-name $CfnExecRoleName `
          --policy-document "file://$IamDir\cfn-exec-trust-policy.json" `
          --profile $Profile
      } | Out-Null
      Invoke-Checked -Description "attach permissions boundary to $CfnExecRoleName" -Command {
        aws iam put-role-permissions-boundary `
          --role-name $CfnExecRoleName `
          --permissions-boundary $BoundaryArn `
          --profile $Profile
      } | Out-Null
    }

    Invoke-Checked -Description "put inline policy on $CfnExecRoleName" -Command {
      aws iam put-role-policy `
        --role-name $CfnExecRoleName `
        --policy-name BandhanCfnExecutionPolicy `
        --policy-document "file://$IamDir\cfn-exec-policy.json" `
        --profile $Profile
    } | Out-Null

    Invoke-Checked -Description "enable termination protection on $StackName" -Command {
      aws cloudformation update-termination-protection `
        --stack-name $StackName `
        --enable-termination-protection `
        --profile $Profile `
        --region $Region | Out-Null
    } | Out-Null

    Invoke-Checked -Description "set stack policy on $StackName" -Command {
      aws cloudformation set-stack-policy `
        --stack-name $StackName `
        --stack-policy-body "file://$IamDir\stack-policy.json" `
        --profile $Profile `
        --region $Region
    } | Out-Null

    Write-Host "Phase 1 complete. Next: run -Phase Phase2-MigrateStack." -ForegroundColor Green
  }

  "Phase2-MigrateStack" {
    Write-Host "=== Phase 2: Prepare, Review & Execute Stack Role Migration ===" -ForegroundColor Cyan

    if (-not (Test-IamEntityExists -Kind "role" -Identifier $CfnExecRoleName)) {
      throw "$CfnExecRoleName does not exist. Run Phase1-ExecutionRole first."
    }

    Push-Location $InfraDir
    try {
      $env:AWS_REGION = $Region
      $env:AWS_PROFILE = $Profile

      Invoke-Checked -Description "npm run build" -Command { npm run build } | Out-Null
      Invoke-Checked -Description "cdk synth --no-lookups" -Command { npx cdk synth --no-lookups | Out-Null } | Out-Null

      $cdkAssetsBin = Join-Path $InfraDir "node_modules\.bin\cdk-assets.cmd"
      if (-not (Test-Path $cdkAssetsBin)) {
        throw "Pinned cdk-assets binary not found at '$cdkAssetsBin'. Run 'npm ci' in infra/ first."
      }
      Invoke-Checked -Description "cdk-assets publish" -Command {
        & $cdkAssetsBin publish -p cdk.out/ShaadiSeatingStack.assets.json
      } | Out-Null

      $manifest = Get-Content -Raw "cdk.out/ShaadiSeatingStack.assets.json" | ConvertFrom-Json
      $tplFile = $manifest.files.PSObject.Properties.Value | Where-Object { $_.source.path -like "*.template.json" } | Select-Object -First 1
      $tplDest = $tplFile.destinations.PSObject.Properties.Value | Select-Object -First 1
      $tplBucket = $tplDest.bucketName.Replace('${AWS::AccountId}', $AccountId).Replace('${AWS::Region}', $Region)
      $templateS3Url = "https://$tplBucket.s3.$Region.amazonaws.com/$($tplDest.objectKey)"

      $csName = "bandhan-role-migration-$(Get-Date -Format 'yyyyMMddHHmmss')"
      Invoke-Checked -Description "create migration change set" -Command {
        aws cloudformation create-change-set `
          --stack-name $StackName `
          --change-set-name $csName `
          --template-url $templateS3Url `
          --parameters ParameterKey=ApiAuthToken,UsePreviousValue=true `
          --capabilities CAPABILITY_IAM `
          --role-arn $CfnExecRoleArn `
          --profile $Profile `
          --region $Region | Out-Null
      } | Out-Null

      Invoke-Checked -Description "wait change-set-create-complete" -Command {
        aws cloudformation wait change-set-create-complete `
          --stack-name $StackName `
          --change-set-name $csName `
          --profile $Profile `
          --region $Region
      } | Out-Null

      Invoke-Checked -Description "describe migration change set" -Command {
        aws cloudformation describe-change-set `
          --stack-name $StackName `
          --change-set-name $csName `
          --query "Changes[].ResourceChange.{Action:Action,LogicalId:LogicalResourceId,Type:ResourceType,Replacement:Replacement}" `
          --output table `
          --profile $Profile `
          --region $Region
      } | Out-Host

      $confirm = Read-Host "Execute migration change set '$csName' using $CfnExecRoleArn? (type YES to proceed)"
      if ($confirm -ne "YES") {
        Invoke-Checked -Description "delete unexecuted migration change set" -Command {
          aws cloudformation delete-change-set `
            --stack-name $StackName `
            --change-set-name $csName `
            --profile $Profile `
            --region $Region
        } | Out-Null
        throw "Migration aborted by operator; change set '$csName' deleted."
      }

      Invoke-Checked -Description "execute migration change set" -Command {
        aws cloudformation execute-change-set `
          --stack-name $StackName `
          --change-set-name $csName `
          --profile $Profile `
          --region $Region
      } | Out-Null

      Invoke-Checked -Description "wait stack-update-complete" -Command {
        aws cloudformation wait stack-update-complete `
          --stack-name $StackName `
          --profile $Profile `
          --region $Region
      } | Out-Null

      Write-Host "Phase 2 complete. Next: run -Phase Phase3-GitHubRoles." -ForegroundColor Green
    } finally {
      Pop-Location
    }
  }

  "Phase3-GitHubRoles" {
    Write-Host "=== Phase 3: Verify Stack RoleARN & Create GitHub Plan/Deploy Roles ===" -ForegroundColor Cyan

    $stackJson = Invoke-Checked -Description "describe $StackName" -Command {
      aws cloudformation describe-stacks `
        --stack-name $StackName `
        --query "Stacks[0].{RoleARN:RoleARN,EnableTerminationProtection:EnableTerminationProtection,StackStatus:StackStatus}" `
        --output json `
        --profile $Profile `
        --region $Region
    }
    $stack = $stackJson | ConvertFrom-Json
    if ($stack.RoleARN -ne $CfnExecRoleArn) {
      throw "Stack RoleARN '$($stack.RoleARN)' has NOT been migrated to '$CfnExecRoleArn'. Run Phase2-MigrateStack first."
    }
    if (-not $stack.EnableTerminationProtection) {
      throw "Stack termination protection is NOT enabled on '$StackName'."
    }
    Write-Host "Verified stack migration: RoleARN=$($stack.RoleARN), Status=$($stack.StackStatus)" -ForegroundColor Green

    foreach ($roleSpec in @(
      @{ Name = $PlanRoleName; Trust = "github-plan-trust-policy.json"; PolicyName = "BandhanGitHubPlanPolicy"; Policy = "github-plan-policy.json"; Desc = "GitHub Actions OIDC planning role (creates change sets only)" },
      @{ Name = $DeployRoleName; Trust = "github-oidc-trust-policy.json"; PolicyName = "BandhanGitHubDeployPolicy"; Policy = "github-deploy-policy.json"; Desc = "GitHub Actions OIDC production role (executes approved change sets only)" }
    )) {
      $exists = Test-IamEntityExists -Kind "role" -Identifier $roleSpec.Name
      if (-not $exists) {
        Invoke-Checked -Description "create $($roleSpec.Name)" -Command {
          aws iam create-role `
            --role-name $roleSpec.Name `
            --assume-role-policy-document "file://$IamDir\$($roleSpec.Trust)" `
            --permissions-boundary $BoundaryArn `
            --description $roleSpec.Desc `
            --profile $Profile | Out-Null
        } | Out-Null
      } else {
        Invoke-Checked -Description "update $($roleSpec.Name) trust policy" -Command {
          aws iam update-assume-role-policy `
            --role-name $roleSpec.Name `
            --policy-document "file://$IamDir\$($roleSpec.Trust)" `
            --profile $Profile
        } | Out-Null
        Invoke-Checked -Description "attach boundary to $($roleSpec.Name)" -Command {
          aws iam put-role-permissions-boundary `
            --role-name $roleSpec.Name `
            --permissions-boundary $BoundaryArn `
            --profile $Profile
        } | Out-Null
      }
      Invoke-Checked -Description "put policy $($roleSpec.PolicyName)" -Command {
        aws iam put-role-policy `
          --role-name $roleSpec.Name `
          --policy-name $roleSpec.PolicyName `
          --policy-document "file://$IamDir\$($roleSpec.Policy)" `
          --profile $Profile
      } | Out-Null
    }

    Write-Host "Phase 3 complete. Both $PlanRoleName and $DeployRoleName are configured." -ForegroundColor Green
  }
}
