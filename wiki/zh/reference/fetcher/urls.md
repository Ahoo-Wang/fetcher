---
title: 'URL 构建与模板'
description: 'URL 构建与模板 — @ahoo-wang/fetcher 8.1.0'
---

# URL 构建与模板

`UrlBuilder` 组合基础 URL、路径替换值和查询记录，不发起请求，也不实现通用 RFC URI-template 展开。

## 构建器 {#builder}

`new UrlBuilder(baseURL?: string, urlTemplateStyle?)`（`baseURL` 默认为 `''`）提供可修改的 `baseURL` 和 `urlTemplateResolver`。`build(url: string, params?: UrlParams): string` 解析路径与查询；`applyParams(url: string, params?: UrlParams): string` 对已拼接基础地址的 URL 做同样处理，不再次添加前缀；`resolveRequestUrl(request: FetchRequest)` 委托给 `build`。`UrlBuilderCapable` 要求 `urlBuilder` 字段。`UrlParams.path` 为可选 `Record<string, any>`，`UrlParams.query` 为可选 `Record<string, any> | URLSearchParams`。

`combineURLs(baseURL, relativeURL)` 去掉拼接处前后多余斜杠。相对 URL 为空时原样返回基础地址；第二个 URL 是绝对地址或协议相对地址时覆盖基础地址。`isAbsoluteURL` 识别可选 scheme 后跟 `//` 的形式，并不识别所有 URI scheme，例如不会把 `data:` 当作绝对地址。

查询值由 `toSearchParams(query)` 序列化：`undefined`/`null` 值被省略，数组按每项生成一个参数（`ids=1&ids=2`，跳过 null/undefined 项），`Date` 转为 ISO 8601 文本，其余值转为 `String(value)`（对象为其字符串表示）。作为 `query` 传入的 `URLSearchParams` 原样使用，保留重复键；`Fetcher` 通过 `copyQuery` 复制它（保持为 `URLSearchParams` 而非展开为空对象），`mergeRequest` 用 `mergeQuery` 合并，后一层中的参数名替换前一层该名称的全部值。另一 realm（同源 iframe、Node `vm` 上下文）创建的 `Date` 或 `URLSearchParams` 与本 realm 创建的同等处理。`formatUrlParam(value)` 是共用的值转文本规则（`Date` → `toISOString()`，其余 `String(value)`）。已有查询保留，新参数追加在 fragment 前；根据已有 `?`、结尾 `?`/`&` 选择分隔符。

## 模板解析器 {#templates}

| 公开 API                                                   | 行为                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UrlTemplateStyle.UriTemplate`                             | 默认枚举值 0，使用 `{id}`。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `UrlTemplateStyle.Express`                                 | 枚举值 1，匹配开头或 `/` 后的 `:id`。参数名是标识符（`[A-Za-z_$][\w$]*`）：`/files/:name.json` 的参数是 `name`。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `getUrlTemplateResolver(style?)`                           | 仅 Express 枚举返回 Express，其余返回共享 URI 解析器。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `UriTemplateResolver`、`uriTemplateResolver`               | 实现 `UrlTemplateResolver` 的类与单例。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `ExpressUrlTemplateResolver`、`expressUrlTemplateResolver` | 对应冒号风格实现。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `extractPathParams(template)`                              | 按出现顺序返回参数名，保留重复；仅检查路径部分（`?` 或 `#` 之前）。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `resolve(template, pathParams?)`                           | 仅对路径部分执行替换（保留任何 `?query` 与 `#fragment`），对每个值的 `formatUrlParam` 文本执行 `encodeURIComponent`。占位符没有值——未传映射、缺少键、`undefined` 或 `null`——时抛（映射仅从 `Object.prototype` 继承的名称，如 `constructor`、`toString`，视为缺少）`Error('Missing required path parameter: <name>')`。有两类值编码后仍会改变 URL 指向的资源或主机，会抛 `Error('Invalid path parameter: <name> ...')`：使整个路径段变成 `.` 或 `..`（含大小写不敏感的 `%2e`，URL 解析器会将其折叠）的值，以及开头处因相邻斜杠而使后一段变成主机的空值（如 `/{org}/{repo}` 的 `org` 为空）。其他位置的空值仍是空路径段。 |
| `urlTemplateRegexResolve(template, regex, params?)`        | 使用调用者提供的正则捕获组确定键名，执行同样的替换与校验规则。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `urlTemplateRegexExtract(template, regex)`                 | 在路径部分（`?` 或 `#` 之前）上调用 `matchAll`；必须使用 global 正则（`g`），`matchAll` 会迭代正则副本，不会修改 `lastIndex`。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

`Date` 值转为 ISO 8601 文本，值内斜杠编码为 `%2F`。`UrlResolveInterceptor` 使用客户端构建器改写 `exchange.request.url`，随后清空 `request.urlParams` 并记住生成的 URL。对同一请求再次运行（如重放请求的拦截器）时保留该 URL，因此 `/api` 这类相对基础地址不会被重复拼接；再次运行前设置的 URL 参数用 `applyParams` 附加，替换后的 URL 则完整解析。名称和顺序常量见[拦截器](./interceptors.md)。无论是否传入参数映射，缺失模板参数都在网络 I/O 前失败。

## 完整示例 {#example}

```ts
import { UrlBuilder, UrlTemplateStyle } from '@ahoo-wang/fetcher';

const urls = new UrlBuilder(
  'https://api.example.com/v1',
  UrlTemplateStyle.UriTemplate,
);
const url = urls.build('/users/{id}?active=true#details', {
  path: { id: 'a/b' },
  query: { page: 2, q: 'hello world' },
});
console.assert(
  url ===
    'https://api.example.com/v1/users/a%2Fb?active=true&page=2&q=hello+world#details',
);
```

## 公开符号与源码 {#symbols}

| 符号                                                                         | 实现                                                                                                                          |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| <a id="urlparams"></a>`UrlParams`                                            | [urlBuilder.ts:29](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlBuilder.ts#L29)                     |
| <a id="urlbuilder"></a>`UrlBuilder`                                          | [urlBuilder.ts:148](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlBuilder.ts#L148)                   |
| <a id="tosearchparams"></a>`toSearchParams`                                  | [urlBuilder.ts:80](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlBuilder.ts#L80)                     |
| <a id="copyquery"></a>`copyQuery`                                            | [urlBuilder.ts:95](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlBuilder.ts#L95)                     |
| <a id="mergequery"></a>`mergeQuery`                                          | [urlBuilder.ts:108](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlBuilder.ts#L108)                   |
| <a id="urlbuildercapable"></a>`UrlBuilderCapable`                            | [urlBuilder.ts:254](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlBuilder.ts#L254)                   |
| <a id="urltemplatestyle"></a>`UrlTemplateStyle`                              | [urlTemplateResolver.ts:22](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L22)   |
| <a id="geturltemplateresolver"></a>`getUrlTemplateResolver`                  | [urlTemplateResolver.ts:65](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L65)   |
| <a id="urltemplateresolver"></a>`UrlTemplateResolver`                        | [urlTemplateResolver.ts:94](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L94)   |
| <a id="formaturlparam"></a>`formatUrlParam`                                  | [urlTemplateResolver.ts:151](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L151) |
| <a id="urltemplateregexresolve"></a>`urlTemplateRegexResolve`                | [urlTemplateResolver.ts:263](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L263) |
| <a id="urltemplateregexextract"></a>`urlTemplateRegexExtract`                | [urlTemplateResolver.ts:303](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L303) |
| <a id="uritemplateresolver"></a>`UriTemplateResolver`                        | [urlTemplateResolver.ts:332](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L332) |
| <a id="uritemplateresolver-instance"></a>`uriTemplateResolver`               | [urlTemplateResolver.ts:424](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L424) |
| <a id="expressurltemplateresolver"></a>`ExpressUrlTemplateResolver`          | [urlTemplateResolver.ts:443](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L443) |
| <a id="expressurltemplateresolver-instance"></a>`expressUrlTemplateResolver` | [urlTemplateResolver.ts:526](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L526) |
| <a id="isabsoluteurl"></a>`isAbsoluteURL`                                    | [urls.ts:27](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urls.ts#L27)                                 |
| <a id="combineurls"></a>`combineURLs`                                        | [urls.ts:49](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urls.ts#L49)                                 |

[包索引](./index.md)
