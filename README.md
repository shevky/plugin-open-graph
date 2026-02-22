# Shevky Plugin: Open Graph

Open Graph, Twitter Card, and JSON-LD metadata generation for Shevky.

## Features

- Fills `page.og`, `page.twitter`, and `page.structuredData`
- Supports schema-driven JSON-LD with `schemaType`
- Runs in both hooks: `content:ready` and `page:meta`
- Produces graph-based structured data for home/about/contact pages
- Supports paginated home listing JSON-LD (`ItemList`)

## Installation

```bash
npm i @shevky/plugin-open-graph
```

## Usage

Add the plugin in `site.json`:

```json
{
  "plugins": ["@shevky/plugin-open-graph"],
  "pluginConfigs": {
    "shevky-open-graph": {
      "twitterSite": "@fatihtatoglu",
      "defaultTwitterCard": "summary_large_image",
      "defaultImage": "/assets/images/default-cover.webp",
      "siteName": "Fatih Tatoğlu",
      "force": false,
      "exposePageMeta": true,
      "enableSearchAction": null,
      "searchActionTarget": "/?q={search_term_string}",
      "searchActionQueryInput": "required name=search_term_string"
    }
  }
}
```

## Mustache Example

```html
<!-- Open Graph -->
<meta property="og:type" content="{{page.og.type}}">
<meta property="og:site_name" content="{{site.title}}">
<meta property="og:title" content="{{page.og.title}}">
<meta property="og:description" content="{{page.og.description}}">
<meta property="og:image" content="{{{page.og.image}}}">
<meta property="og:image:secure_url" content="{{{page.og.image}}}">
<meta property="og:url" content="{{{page.og.url}}}">
<meta property="og:locale" content="{{page.og.locale}}">
{{#page.og.altLocale}}
<meta property="og:locale:alternate" content="{{.}}">
{{/page.og.altLocale}}

<!-- Twitter -->
<meta name="twitter:card" content="{{page.twitter.card}}">
<meta name="twitter:title" content="{{page.twitter.title}}">
<meta name="twitter:description" content="{{page.twitter.description}}">
<meta name="twitter:image" content="{{{page.twitter.image}}}">
<meta name="twitter:url" content="{{{page.twitter.url}}}">
{{#page.twitter.site}}
<meta name="twitter:site" content="{{.}}">
{{/page.twitter.site}}

{{#page.structuredData}}
<script type="application/ld+json">
  {{{page.structuredData}}}
</script>
{{/page.structuredData}}
```

## `schemaType`

Use explicit `schemaType` in front matter:

- `post` -> graph: `WebSite` + `Person` + `WebPage` + `BlogPosting` (+ `ImageObject` when present)
- `home` -> graph: `WebSite` + `Person` + `WebPage/CollectionPage/HomePage`
- `collection` + `collectionType: home` -> paginated home graph
- `about` -> graph: `WebSite` + `Person` + `AboutPage`
- `contact` -> graph: `WebSite` + `Person` + `ContactPage`
- `collection` -> graph: `WebSite` + `Person` + `WebPage/CollectionPage` (+ `mainEntity: ItemList` when entries exist)
- `page` -> `WebPage`
- `policy` -> graph: `WebSite` + `Person` + `WebPage` (policy-aware genre)

### Post extras (for `schemaType: post`)

- `wordCount` is included only when `wordCount` exists in front matter
- `categoryUrl` + `categoryLabel` add:
  - `WebPage.breadcrumb` (`Home -> Category -> Post`)
  - `BlogPosting.about` reference to category webpage (`<categoryUrl>#webpage`)
- `ImageObject.width` and `ImageObject.height` are included when one of these exists:
  - `primaryImageWidth` / `primaryImageHeight`
  - `ogImageWidth` / `ogImageHeight`
  - `coverWidth` / `coverHeight`

### Collection i18n keys

Recommended grouped structure:

- `seo.collections.tag.description`
- `seo.collections.tag.itemList.name`
- `seo.collections.category.description`
- `seo.collections.category.itemList.name`
- `seo.collections.series.description`
- `seo.collections.series.itemList.name`
- `seo.collections.default.itemList.name` (optional fallback)

Templates can include `{{label}}`.

### Policy Type and i18n (for `schemaType: policy`)

You can classify policy pages in two ways:

- Explicit: set `policyType` (recommended)
- Automatic: configure keyword hints in i18n and let plugin infer from title/slug/category

Supported i18n keys:

- `seo.policy.hints` -> object map (`<type>` -> list of match tokens)
- `seo.policy.genre.<type>` -> `genre` array for that type
- `seo.policy.genre.default` -> fallback `genre`

Example:

```json
{
  "seo": {
    "policy": {
      "hints": {
        "cookie": {
          "tr": ["çerez", "cookies"],
          "en": ["cookie", "cookies"]
        },
        "terms": {
          "tr": ["kullanım koşulları", "kullanim kosullari"],
          "en": ["terms of use", "terms"]
        },
        "disclaimer": {
          "tr": ["sorumluluk reddi"],
          "en": ["disclaimer"]
        }
      },
      "genre": {
        "cookie": {
          "tr": ["Çerez Politikası", "Hukuki"],
          "en": ["Cookie Policy", "Legal"]
        },
        "terms": {
          "tr": ["Kullanım Koşulları", "Hukuki"],
          "en": ["Terms of Use", "Legal"]
        },
        "disclaimer": {
          "tr": ["Sorumluluk Reddi", "Hukuki"],
          "en": ["Disclaimer", "Legal"]
        },
        "default": {
          "tr": ["Politika", "Hukuki"],
          "en": ["Policy", "Legal"]
        }
      }
    }
  }
}
```

Example:

```yaml
---
lang: en
title: NVIDIA Jetson Orin Nano Setup
slug: nvidia-jetson-orin-nano-setup
schemaType: post
template: post
cover: /assets/images/jetson-orin-nano-super-developer-kit.webp
description: Step-by-step setup guide.
date: 2026-01-14
updated: 2026-01-15
keywords:
  - jetson
  - jetpack
---
```

## Config Options

- `twitterSite`: X/Twitter handle for `twitter:site`
- `defaultTwitterCard`: default card type (`summary_large_image`)
- `defaultImage`: fallback image when page has no cover
- `siteName`: optional override for `og:site_name`
- `force`: overwrite existing front matter meta fields
- `exposePageMeta`: expose computed object as `page.pageMeta`
- `enableSearchAction`: force enable/disable `SearchAction` on home graph
- `searchActionTarget`: URL template for search action
- `searchActionQueryInput`: query-input string for `SearchAction`

## Notes

- Core should stay focused on markdown-to-html. This plugin handles SEO meta generation.
- If plugin is not used, only front-matter-driven meta fields are available.

## License

MIT
