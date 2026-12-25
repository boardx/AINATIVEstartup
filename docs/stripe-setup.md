# Global Startup 订阅开通与验收

Stripe 商户负责收款与结算。网站用户使用自己的通行密钥登录。旧的试点意向、浏览器中的撤回凭证和 Stripe 付款邮箱都不能用来认领订阅。

## 生产环境使用 Payment Links

收款方为 boardx.us。两个独立的美元月费产品分别为 Global Startup Team 和 Global Startup Studio。按商户确认，暂未启用自动计税，标价每月 199 或 1,490 美元。只从 [账户与订阅](https://global-startup.org/#plans) 进入结账。请勿发布或转发直接付款链接。Stripe 托管门户使用结账邮箱验证，可查看账单、更换付款方式与在计费周期结束时取消续费。未更改商户默认门户。

1. 登录后选择方案并同意月付。Worker 在 D1 创建随机订单，向 [Stripe 付款链接传递订单号](https://docs.stripe.com/payment-links/url-parameters)。重复点击同档方案复用未决订单。切换方案前关闭旧页。
2. 正式端点为 `https://global-startup.org/venturescope/api/billing/webhook`，事件清单见 `src/billing-contract.mjs`。使用 Stripe SDK 检查原始请求签名和环境。由已付款的结账、有效的订阅和已付款发票三者交叉核实订单、客户、产品价格、美元金额及有效期。到期、欠费或风险审核暂停权限。研究与结账由不同接口处理。
3. Cloudflare 加密 Secret `STRIPE_WEBHOOK_CONFIG` 中使用 JSON，字段为 `mode`、`account`、`team`、`studio`、`webhook`、`portal` 和 `links`。其中 `team`、`studio` 为 Stripe 价格 ID，`links` 包含两档各自的 `id` 和 `url` 以及门户登录链接 `portal`。生产不需要长期 API 密钥。签名密钥仅保存到 Secret，不能进入前端、代码包或日志。轮换前先确认 Stripe 端点和当前 Secret 对应。
4. [Stripe 通知](https://docs.stripe.com/billing/subscriptions/webhooks) 可能乱序。运营人员应在 Stripe Workbench 检查通知失败，并核对下列只读查询。缺少订单号、付款链接被转发、旧页重复付费、金额不匹配和风险事件均需人工核对。对未匹配款项，先在 Stripe 复核事件、订阅与发票，再与客户核实归属。请勿让已付款客户重复付款。未授权时不要退款、扣款或修改权限。付款链接本身可重复打开，前端提示和服务端防重复授权不能阻止用户在两个已打开的 Stripe 页面上分别付款。

```sql
SELECT reason,count(*) FROM link_exceptions GROUP BY reason;
SELECT status,plan,count(*) FROM billing_orders GROUP BY status,plan;
SELECT count(*) FROM billing_orders WHERE status='processing' AND updated < unixepoch()-900;
```

## 生产交付与独立验收

从[决策简报](https://global-startup.org/#briefs)先预览、再登录并明确同意保存任务。客户可以使用已有有效订阅，或另行确认订阅并在 Stripe 自助付款。回调签名及订单有效后，后台异步生成并交付到账户，定时任务补偿超时。只购买订阅而未提交需求的客户仍可直接使用深度分析。参阅[云端运营与验收](../README.md#云端运营与验收)与[只读汇总](../scripts/operations-audit.sql)。

## 本地验证 Payment Links

在完成本机 D1 初始化、应用迁移且没有连接真实密钥的工作区中运行 `npm run dev:checkout-test`。在另一终端执行 `npm run checkout-test`。脚本只允许 localhost，使用虚拟通行密钥与临时签名数据。它不会访问 Stripe、真实支付卡或生产数据库。完成后关闭本机服务器。

2026 年 12 月 25 日验证了正式站注册、重新登录、订阅前拒绝访问、返回网址不能授予权限、订单与付款链接关联。实际扣款、正式通知送达和真实续费仍须用首笔自愿购买核实。请在首次交易后检查 Stripe 的已付款订阅、Webhook 成功投递、站内权限和账单门户。

## 另建独立测试环境时的 Checkout Sessions 方案

以下脚本适用于使用运行密钥的独立环境。当前生产已配置专属 Payment Links，勿直接将另一套配置覆盖到同一商户或线上 Worker。两个模式的签名处理与订单关联不同。迁移需要单独验证存量续费。

1. 在 [Stripe 控制台](https://dashboard.stripe.com/) 确定收款账户。独立项目可在账户菜单中新建商户。由有权代表商户的人完成[主体认证和银行结算设置](https://docs.stripe.com/get-started/account/set-up)，检查商户名称、账单描述、支持渠道、退款政策及续费说明。脚本会在收款或结算尚未启用时停止。
2. 核对销售税、VAT 或 GST 的适用地区。当前脚本没有开启自动计税。若需要代收税款，先确认 [Stripe Tax 注册、商品税码和价格含税方式](https://docs.stripe.com/billing/taxes/collect-taxes)，并在启用正式收款前相应更新商品、Checkout 和验证测试。
3. 先在独立沙盒验证。正式部署前确认目标 Cloudflare 账户、D1 迁移、Worker `venturescope-ai`、Workers AI 和 `global-startup.org/venturescope/*` 路由均已就绪。配置脚本不会迁移 D1 或部署源代码。

## 受限密钥

从 [Stripe 密钥管理](https://dashboard.stripe.com/apikeys) 为相同账户和环境创建两把[受限密钥](https://docs.stripe.com/keys#limit-access)。通过密钥管理器向脚本进程注入下列环境变量。不要把实际密钥粘贴到聊天、命令行、仓库、录屏或日志中。

| 变量 | 用途及所需 API 权限 |
| --- | --- |
| `STRIPE_SETUP_KEY` | 读取当前账户，读写 Products、Prices 和 Billing Portal 配置。正式环境还需读写 Webhook Endpoints。该密钥只在配置时使用。 |
| `STRIPE_RUNTIME_KEY` | 读取当前账户，创建 Customer，创建、读取及过期 Checkout Session，创建 Billing Portal Session，读取 Subscription、Invoice、Invoice Payment 及 Charge。按沙盒请求记录核对需要的关联读取权限。 |
| `STRIPE_WEBHOOK_SECRET` | 本地测试用本次 Stripe CLI 转发签名密钥。首次创建正式端点时留空。复用已存在的正式端点时，从对应端点安全注入签名密钥。 |

正式环境只把运行密钥、签名密钥、收款账户和计费资源 ID 作为一项 `STRIPE_CONFIG` 经标准输入写入 [Worker Secret](https://developers.cloudflare.com/workers/configuration/secrets/)。配置密钥不会传给 Wrangler。正式与测试密钥不可混用。

## 独立沙盒

在已连接到对应沙盒的 Stripe CLI 中启动转发。签名密钥仅供本机使用。将下方账户示例替换为该沙盒的账户 ID。

```sh
stripe listen --forward-to http://localhost:8794/venturescope/api/billing/webhook
```

另开终端，在注入沙盒密钥后运行以下命令。

```sh
node scripts/configure-stripe.mjs test acct_SANDBOX
npm run dev -- --ip 127.0.0.1 --port 8794
```

测试命令仅在沙盒建立套餐和客户门户。配置文件 `.dev.vars` 对应当前工作区，权限为 0600，已排除在 Git 和交付包之外。若文件已存在，脚本会停止以免覆盖已有配置。用同一主机名打开 [本地套餐页](http://localhost:8794/#plans)。只有在本机受控环境中使用 [Stripe 测试支付方式](https://docs.stripe.com/testing)。本机默认不绑定 Workers AI，可验收订阅和权限状态，推理另行验证。

## 正式开通

正式操作会创建美元月订阅 Team 199 美元、Studio 1,490 美元、专属客户门户和 [Webhook](https://docs.stripe.com/billing/subscriptions/webhooks)。门户提供发票查询、更新付款方式和到期取消。先核对商户 ID、月费、税务及 Cloudflare 登录目标，随后运行以下命令。命令不会向客户发起付款。

```sh
node scripts/configure-stripe.mjs live acct_MERCHANT --enable-live
```

端点为 `https://global-startup.org/venturescope/api/billing/webhook`，版本为 `2026-12-16.endive`。实际事件清单和服务端共用 [billing-contract.mjs](../src/billing-contract.mjs)。若配置中断，用同一账户重新执行。脚本核对已创建的产品、价格、门户和端点，发现冲突时停止。Stripe 仅在创建时返回签名密钥。若端点已存在，需在控制台核对该端点并注入其密钥。若 Worker 中已有配置，先核实之前的写入结果，确认需要重新写入时才追加 `--replace`。不要用此选项切换在营商户。

## 验收与维护

- 在沙盒中完成注册、退出和重新登录，核对套餐金额与续费说明，再提交测试付款。核对 Stripe 事件交付成功、套餐状态和配额。再次登录应仍能看到原订阅。
- 验证取消结账、延迟支付、失败支付、重复回调、新旧回调乱序、退款和风险事件。直接打开 `#plans/success` 不能开通权限。用另一通行密钥账户操作时不能访问前一账户的账单与订阅。
- 从客户门户查看发票和取消续订。核实服务到期前仍可用，到期或失去有效付款后不能继续调用深度分析。
- 正式发布后核对 [线上套餐页](https://global-startup.org/#plans) 与 [账户状态接口](https://global-startup.org/venturescope/api/account)，确认匿名用户无付费权限。首次真实订阅由有购买意愿的用户主动完成，核对 Stripe 账单、Webhook 投递及 Agent 访问记录。勿用正式环境制造测试交易。
- 配置完成后撤销不再使用的配置密钥。运行密钥轮换时先验证新密钥并更新 Worker，确认正常后再停用旧密钥。监控 Stripe 投递失败、退款、争议和欺诈预警，及时核对受影响的订阅。
