#!/usr/bin/env bash
# One-shot Google Cloud Shell script to migrate sync-stats.yml from static SA JSON
# to keyless Workload Identity Federation (OIDC) for hippo0913/hippo0913.github.io.
#
# Usage (in Google Cloud Shell or any host with authenticated `gcloud`):
#   bash tools/setup-gcp-oidc.sh <GCP_PROJECT_ID> <SERVICE_ACCOUNT_EMAIL>
set -euo pipefail

PROJECT_ID="${1:-}"
SA_EMAIL="${2:-}"
GITHUB_REPO="${3:-hippo0913/hippo0913.github.io}"
POOL_ID="github-actions-pool"
PROVIDER_ID="github-oidc-provider"

if [[ -z "$PROJECT_ID" || -z "$SA_EMAIL" ]]; then
  echo "Usage: $0 <GCP_PROJECT_ID> <SERVICE_ACCOUNT_EMAIL> [owner/repo]" >&2
  exit 2
fi

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
gcloud services enable iamcredentials.googleapis.com --project="$PROJECT_ID"

if ! gcloud iam workload-identity-pools describe "$POOL_ID" --location=global --project="$PROJECT_ID" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools create "$POOL_ID" \
    --project="$PROJECT_ID" \
    --location=global \
    --display-name="GitHub Actions OIDC Pool"
fi

if ! gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" \
    --workload-identity-pool="$POOL_ID" --location=global --project="$PROJECT_ID" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER_ID" \
    --project="$PROJECT_ID" \
    --location=global \
    --workload-identity-pool="$POOL_ID" \
    --display-name="GitHub OIDC Provider" \
    --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository=='${GITHUB_REPO}'" \
    --issuer-uri="https://token.actions.githubusercontent.com"
fi

gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --project="$PROJECT_ID" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.repository/${GITHUB_REPO}"

PROVIDER_NAME="projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/providers/${PROVIDER_ID}"
echo ""
echo "=== Set these 2 GitHub Repository Variables (Settings -> Variables -> Actions) ==="
echo "GCP_WORKLOAD_IDENTITY_PROVIDER=${PROVIDER_NAME}"
echo "GCP_SERVICE_ACCOUNT_EMAIL=${SA_EMAIL}"
echo "=== After verifying sync-stats.yml succeeds via OIDC, delete Secret GOOGLE_SERVICE_ACCOUNT_JSON ==="
