# Shopify Vibe Partner Program

## Introduction

The Shopify Vibe Partner Program enables AI-powered development platforms to integrate Shopify's commerce capabilities directly into their product experience. Through this program, vibe coding platforms can offer their users the ability to create fully functional Shopify stores, complete with products, storefronts, and checkout - all generated through AI-assisted development workflows.

This integration allows your platform's users to go from idea to live commerce in a seamless experience, with Shopify handling the underlying commerce infrastructure.

## Audience

This documentation is intended for the engineering and development teams responsible for implementing the Shopify integration within your platform.

> **Note:** Before proceeding with the technical implementation, someone on your team should create a Shopify Partner account. Any member of your organization can sign up directly. Keep in mind that the email address used to create the Partner account will be set as the account owner email on all dev stores created through the Vibe Store APIs, and will remain the owner until a store is claimed by the end user.

## Shareable agent skills

These standalone skills cover external storefront domain publishing and ownership verification:

- [Integrate the domain APIs](skills/shopify-external-domain-integration/SKILL.md): for partner engineering teams and coding agents implementing backend support, permissions, DNS handling, and tests.
- [Use the integrated domain APIs](skills/shopify-external-domains/SKILL.md): for runtime agents publishing hostnames and guiding DNS verification through the partner's authenticated tools.

Share either skill directory independently. Keep the filename `SKILL.md` and its parent directory name when installing it in an agent host's skills directory. The runtime skill describes the Shopify operations; each partner must expose and document its own authenticated tool interface.

## In This Guide

- [Merchant Journey](merchant_journey/overall_merchant_flow.md)
  - [Merchant flow](merchant_journey/overall_merchant_flow.md)
  - [Content guidelines](merchant_journey/overall_content_guidelines.md)
  - [Integrate with Shopify](merchant_journey/integrate_with_shopify.md)
  - [Create a new store and claim](merchant_journey/create_and_claim_store.md)
  - [Connect to an existing store](merchant_journey/connect_existing_store.md)
  - [Partner sales channel](merchant_journey/partner_sales_channel.md)
  - [Shopify onboarding steps](merchant_journey/shopify_onboarding.md)
- [Technical Reference](technical_reference.md)
