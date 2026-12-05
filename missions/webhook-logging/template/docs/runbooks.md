# Runbooks

## Database failover

Symptoms: checkout requests time out, `ECONNREFUSED` in the service output.

1. Check the primary's health in the cloud console.
2. If the primary is down, promote the replica and restart the service.
