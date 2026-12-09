---
name: shopify-external-domain-integration
description: Implement Shopify external storefront domain publishing and DNS ownership verification in a partner platform. Use when adding backend support, app permissions, authenticated agent tools, DNS handling, or integration tests for externalPartnerStorefrontDomainPublish and externalPartnerStorefrontDomainVerifyTxt. Not for operating an already integrated store.
metadata:
  audience: partner-engineering
  api-version: unstable
  source-pr: https://github.com/Shopify/ai-agent-partner-sales-channel-template/pull/79
---

# Integrate Shopify external storefront domains

Build the partner-side integration that associates a platform-hosted storefront hostname with a Shopify store and verifies ownership when required. Shopify continues to power commerce and checkout; your platform owns deployment, hostname attachment, traffic routing, and HTTPS.

This skill is self-contained. It describes the two domain mutations, not store creation, app installation, product publishing, domain registration, or a general-purpose DNS API. Use the current Shopify AI Toolkit to check the unstable schema before implementing or changing the operations.

## 1. Establish access and trust boundaries

- Obtain Shopify onboarding access for the selected partner/app and shop. A scope grant alone does not establish feature eligibility.
- Install the partner's Sales Channel App on the shop and have a stable deployed storefront hostname.
- Append `write_domains` to the existing `[access_scopes].scopes` string in `shopify.app.toml`. Preserve existing scopes, release the configuration, and obtain the added permission through the app's authorization flow. Editing TOML alone does not authorize an existing installation.
- Keep credentials server-side. For this partner flow, use the Sales Channel App's offline shop Admin token before claim and an online user token enforcing the user's permissions for user-directed operations after claim or on existing stores. Handle token expiry through the authorized flow for that token type. Partner App/global and Storefront API tokens cannot authenticate these mutations.
- Bind the authenticated project to its installed app and canonical `myshopify.com` shop domain in trusted server-side configuration. Do not let an LLM, submitted hostname, or arbitrary request URL select the shop receiving an Admin token.
- Obtain authority to change DNS for the full ownership-record name, or provide exact instructions for the merchant's DNS administrator.

Use an explicitly configured **unstable Admin GraphQL client** for these operations; a template's stable default does not expose them. Isolate this from unrelated stable API calls and webhook versions.

```http
POST https://<SHOP_SUBDOMAIN>.myshopify.com/admin/api/unstable/graphql.json
Content-Type: application/json
X-Shopify-Access-Token: <SHOP_ADMIN_ACCESS_TOKEN>
```

Send a JSON request body with `query` containing the GraphQL document and `variables` containing its inputs. All examples are illustrative, not live execution results. Never put real tokens in a skill, model context, browser bundle, or log.

## 2. Publish the approved hostname

Accept a hostname, such as `storefront.example.com`, not a URL, path, port, or checkout address. Validate it server-side and authorize its association with the current project before calling Shopify. A hostname change is a configuration change, not a read.

```graphql
mutation PublishExternalStorefrontDomain($host: String!) {
  externalPartnerStorefrontDomainPublish(host: $host) {
    domain {
      host
      verificationStatus
      verificationRecords {
        type
        name
        value
        status
      }
    }
    resourceCreated
    userErrors {
      code
      field
      message
    }
  }
}
```

```json
{
  "host": "storefront.example.com"
}
```

Apply the response checks below, then persist the returned `domain.host` with the shop, publishing app, project, verification status, and latest verification records. Also record which operation produced the result, its time, and whether verify completed successfully: a `VERIFIED` publish with records is not a completed verify. Shopify may normalize hostname case. Use this saved host for verification rather than reconstructing it from user input.

`resourceCreated` is a nullable creation/reuse indicator, **not success or readiness**. A repeat publish can return `false` while verification remains incomplete.

| Publish result after response checks | Next action |
| --- | --- |
| `VERIFIED` and empty `verificationRecords` | Skip TXT setup and the verify mutation. An eligible allowlisted development host can connect without a TXT verification object. Do not assume activation is complete. |
| Nonempty `verificationRecords`, even with `VERIFIED` and all records `OK` | Apply only necessary DNS changes, then call verify. |
| Any other combination | Inspect the returned status and records; handle failure or escalate inconsistent/unknown results. Do not infer readiness. |

## 3. Handle ownership DNS safely

Process each returned record using its actual `type`, `name`, `value`, and `status`. The current record type is `TXT`; the returned `value` is the **required ownership proof**, not an observed conflicting value.

| Record status | Action |
| --- | --- |
| `ADD` | Add the required TXT value. |
| `FAILURE` | Resolve the conflicting ownership value at that verification name. |
| `OK` | Leave the record unchanged. |
| Unknown | Stop automatic DNS changes and check the current schema/contract. |

The returned `name` is relative to the storefront hostname's **apex/registrable domain**. Form the full name as `name + "." + apex`. For `storefront.example.com`, the apex is `example.com`. Determine the apex using trusted domain/public-suffix handling; do not assume every apex consists of the last two labels.

Find the authoritative DNS zone for that full name. A zone delegated just for `storefront.example.com` may not contain the required record. Translate to the DNS provider's relative-name or fully-qualified-name format without appending the apex twice. Never invent a verification prefix or proof value.

Preserve unrelated DNS records and TXT values, including other values in the same record set. Do not replace traffic-routing A/AAAA/CNAME records as part of ownership verification. DNS-provider acceptance is not proof that Shopify can observe the change; allow for propagation without promising a fixed delay.

## 4. Verify with the same shop and publishing app

Use the saved `domain.host` from publish. An authorized token may be refreshed, but the shop and publishing app identity must stay the same.

```graphql
mutation VerifyExternalStorefrontDomainTxt($host: String!) {
  externalPartnerStorefrontDomainVerifyTxt(host: $host) {
    domain {
      host
      verificationStatus
      verificationRecords {
        type
        name
        value
        status
      }
    }
    userErrors {
      code
      field
      message
    }
  }
}
```

```json
{
  "host": "storefront.example.com"
}
```

Replace the example host with the actual saved host. Verify is a **mutation**, not a read-only DNS lookup: a successful check can start asynchronous connection work.

After response checks, save the fresh result:

- `ACTION_REQUIRED`: required DNS is still missing. Inspect records and the authoritative zone for their full names.
- `FAILED`: conflicting DNS or terminal/expired verification may require intervention. Fixing DNS alone may not revive an expired or terminal verification.
- `VERIFIED`: Shopify has observed the required ownership proof; verified records are `OK`. This is not activation, primary-domain, or certificate readiness.

## 5. Preserve errors and distinct readiness states

For **both** operations, inspect all of the following before advancing the workflow:

1. Transport failure, non-success HTTP status, and an unreadable response.
2. Top-level GraphQL `errors`, including responses containing partial `data`.
3. Every payload `userErrors` entry; preserve `code`, `field`, and `message`. Both `code` and `field` can be null.
4. Missing/null payload or `domain`, then the domain and record statuses.

HTTP 200, an empty user-error list, `resourceCreated: false`, or a saved hostname alone is not a completed connection. Preserve partial results for diagnosis without treating them as success or assuming nothing changed.

Track ownership verification separately from platform deployment, hostname attachment, HTTPS, and any independently confirmed Shopify activation. Neither mutation exposes activation or certificate readiness, nor guarantees primary-domain selection. Do not invent a domain-status query or use publish/verify to poll for activation.

Keep Shopify Admin and Storefront API endpoints on their configured contracts. Use checkout and customer-account URLs returned by their respective Shopify APIs; do not rewrite them to the external hostname or append arbitrary Shopify paths to it.

## 6. Expose a constrained interface to runtime agents

Provide authenticated backend tools/actions for publishing an approved hostname and verifying the saved hostname. **There are no universal partner tool names or REST routes specified here**; document the actual tool schemas for your agent host.

- Accept an authorized project/connection reference, not model-supplied credentials or an arbitrary shop endpoint. Resolve the shop, installed app, and appropriate token server-side.
- For publish, validate the proposed host and the user's authority to associate it. For verify, resolve or validate the host against the latest saved publish result.
- Return the domain fields above, nullable publish `resourceCreated`, structured errors, and sanitized transport/top-level GraphQL failure details. Keep proof records available to authorized DNS workflows; never return access tokens.
- Preserve Shopify's verification state. If you add a partner UI/workflow state or a computed full DNS name, clearly distinguish it from Shopify response fields.
- Make DNS writes a separately authorized capability. If unsupported, return instructions instead of pretending DNS was changed.
- Serialize conflicting hostname changes per project. Record actions and outcomes without credentials, and retain enough context to diagnose an ambiguous/lost response.

## 7. Recover deliberately

| Error or condition | Recovery |
| --- | --- |
| `FEATURE_NOT_ENABLED` or access rejection | Check partner/app/shop onboarding, granted `write_domains`, and the current user's permissions. Do not assume every rejection is HTTP 403 or a bad token. |
| `APP_NOT_INSTALLED` | Restore the intended Sales Channel App installation through the supported connection flow. |
| Host validation or connection conflict | Correct the host or resolve the existing connection; do not try random hostnames. |
| `EXTERNAL_STOREFRONT_DOMAIN_NOT_ENTITLED_ERROR` / `MAXIMUM_EXTERNAL_DOMAINS_ERROR` | Resolve shop entitlement or domain limits before retrying. Do not automatically remove another domain. |
| `PUBLISHED_BY_ANOTHER_API_CLIENT` | Resolve publishing-app ownership; do not switch credentials to bypass it. |
| `DOMAIN_VERIFICATION_NOT_FOUND` | Check the saved host, shop/app identity, and whether publish returned the verified/empty-record branch that must skip verify. |
| Transport failure, throttling, or transient DNS/projection error | Use bounded backoff under Admin API guidance. Top-level `UNAVAILABLE` can be transient. A lost/error response may follow a partial side effect; do not blindly replay mutations. |
| Expired or terminal verification | A deliberate re-publish may be required. Use fresh returned DNS names/values and obtain approval for any new DNS change. |

After a DNS correction propagates, verify can be run again with bounded retry/error handling. Do not use publish as a status poll. For eligible development hosts connected without TXT verification, publishing a changed hostname can remove the same app's superseded hosts; make that consequence explicit before a host replacement.

## Acceptance checklist

Use mocks/contract tests for failure branches and an explicitly authorized development shop/DNS zone for end-to-end tests. Do not make production DNS changes just to validate this skill.

- [ ] Requests use `unstable`, granted `write_domains`, the installed Sales Channel App, and the expected shop/token context.
- [ ] Cross-project/shop substitution, unauthorized hosts, arbitrary endpoints, and credential exposure are rejected.
- [ ] Publish handles a new verification, reused verification (`resourceCreated: false`), and nullable `resourceCreated` without equating creation with readiness.
- [ ] `VERIFIED` plus no records skips verify; a nonempty list still triggers verify even when already `VERIFIED`/`OK`.
- [ ] DNS handling covers `ADD`/`FAILURE`/`OK`, multi-label suffixes, delegated zones, provider name formats, propagation, and unrelated TXT preservation.
- [ ] Both operations handle HTTP/transport errors, partial GraphQL data with errors, user errors with nullable fields, null payload/domain, and unknown states.
- [ ] Verify covers `ACTION_REQUIRED`, `FAILED`, and `VERIFIED`; missing verification and changed app identity are not treated as DNS-only failures.
- [ ] Lost responses and throttling cannot create an unbounded mutation loop; terminal recovery uses fresh proof records.
- [ ] Host replacement is deliberate; the UI never equates ownership proof with activation, HTTPS, or readiness to sell.
- [ ] End-to-end testing records real outcomes separately from mocked/schema-only validation.

## References

- [Publish mutation and required scope](https://shopify.dev/docs/api/admin-graphql/unstable/mutations/externalPartnerStorefrontDomainPublish)
- [Verify TXT mutation and required scope](https://shopify.dev/docs/api/admin-graphql/unstable/mutations/externalPartnerStorefrontDomainVerifyTxt)
- [External storefront domain object](https://shopify.dev/docs/api/admin-graphql/unstable/objects/ExternalPartnerStorefrontDomain)
- [App access-scope configuration](https://shopify.dev/docs/apps/tools/cli/configuration#access_scopes)
- [Admin GraphQL API and error handling](https://shopify.dev/docs/api/admin-graphql/unstable)
- [Source partner workflow: PR #79](https://github.com/Shopify/ai-agent-partner-sales-channel-template/pull/79) (reviewed at commit `63590c1ed143c1abc6f4bdf063f9f6da8ce5cff6`)
