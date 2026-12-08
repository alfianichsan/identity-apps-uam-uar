#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
IS_HOME="${IS_HOME:-/Users/alfianichsan/Project/WSO2/identity-server/wso2is-7.3.1-IAM}"
WEBAPPS_DIR="${IS_HOME}/repository/deployment/server/webapps"

mvn -f "${SCRIPT_DIR}/pom.xml" clean package
cp "${SCRIPT_DIR}/target/api#uam-uar#v1.war" "${WEBAPPS_DIR}/api#uam-uar#v1.war"
echo "Deployed api#uam-uar#v1.war to ${WEBAPPS_DIR}"
