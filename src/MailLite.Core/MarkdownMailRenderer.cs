using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using Markdig;
using MimeKit;
using PreMailerInline = PreMailer.Net.PreMailer;

namespace MailLite.Core;

/// <summary>
/// 将 Markdown 转换为普通邮箱客户端可稳定渲染的 HTML（内联样式、无外部 CSS、无 JS），
/// 并生成对应的 text/plain 备选正文。
/// </summary>
public static partial class MarkdownMailRenderer
{
    private static readonly MarkdownPipeline Pipeline = new MarkdownPipelineBuilder()
        .UseAdvancedExtensions()
        .Build();

    private const string EmailCss = """
        body { margin:0; padding:0; background-color:#ffffff; color:#24292f; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',Arial,sans-serif; font-size:14px; line-height:1.7; }
        h1 { font-size:24px; line-height:1.35; margin:24px 0 12px; padding:0 0 8px; border-bottom:1px solid #d0d7de; color:#1f2328; font-weight:700; }
        h2 { font-size:20px; line-height:1.4; margin:22px 0 10px; padding:0 0 6px; border-bottom:1px solid #d8dee4; color:#1f2328; font-weight:700; }
        h3 { font-size:16px; line-height:1.4; margin:18px 0 8px; color:#1f2328; font-weight:700; }
        h4, h5, h6 { font-size:14px; line-height:1.4; margin:14px 0 6px; color:#1f2328; font-weight:700; }
        p { margin:0 0 12px; }
        strong { font-weight:700; color:#1f2328; }
        em { font-style:italic; }
        del { text-decoration:line-through; color:#6e7781; }
        a { color:#0969da; text-decoration:underline; }
        ul, ol { margin:0 0 12px; padding-left:24px; }
        li { margin:0 0 6px; }
        blockquote { margin:0 0 14px; padding:8px 14px; border-left:4px solid #0969da; background-color:#f6f8fa; color:#57606a; }
        blockquote p { margin:0; }
        pre { margin:0 0 14px; padding:12px 14px; background-color:#f6f8fa; border:1px solid #d0d7de; border-radius:4px; font-family:Consolas,'Courier New',monospace; font-size:12px; line-height:1.5; white-space:pre-wrap; word-break:break-all; }
        code { padding:2px 5px; background-color:#f6f8fa; border:1px solid #d8dee4; border-radius:3px; font-family:Consolas,'Courier New',monospace; font-size:12px; }
        pre code { padding:0; border:0; background-color:transparent; }
        table { border-collapse:collapse; margin:0 0 14px; width:100%; font-size:13px; }
        th { padding:8px 10px; border:1px solid #d0d7de; background-color:#f6f8fa; text-align:left; font-weight:700; }
        td { padding:8px 10px; border:1px solid #d0d7de; text-align:left; }
        img { max-width:100%; height:auto; border:0; }
        hr { border:0; border-top:1px solid #d0d7de; margin:20px 0; }
        input { margin-right:6px; }
        """;

    public static RenderedMail Render(string markdown)
    {
        markdown ??= string.Empty;
        var safeMarkdown = SanitizeMarkdown(markdown);
        var rawHtml = Markdown.ToHtml(safeMarkdown, Pipeline);
        var inlined = PreMailerInline.MoveCssInline(
            WrapDocument(rawHtml),
            removeStyleElements: true,
            css: EmailCss,
            stripIdAndClassAttributes: true,
            useEmailFormatter: true).Html;

        return new RenderedMail(
            Html: inlined,
            PlainText: ToPlainText(rawHtml));
    }

    public static MimeMessage BuildMimeMessage(MailAccount account, ComposeMail compose)
    {
        if (string.IsNullOrWhiteSpace(account?.Email) || !account.Email.Contains('@'))
            throw new ArgumentException("发件人邮箱地址无效");
        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(
            string.IsNullOrWhiteSpace(account.DisplayName) ? account.Email : account.DisplayName,
            account.Email));

        AddAddresses(message.To, compose.To);
        AddAddresses(message.Cc, compose.Cc);
        AddAddresses(message.Bcc, compose.Bcc);

        if (message.To.Count == 0 && message.Cc.Count == 0 && message.Bcc.Count == 0)
            throw new ArgumentException("收件人不能为空");

        message.Subject = compose.Subject ?? string.Empty;

        RenderedMail rendered;
        if (!string.IsNullOrWhiteSpace(compose.HtmlBody))
            rendered = new RenderedMail(compose.HtmlBody, compose.PlainBody ?? ToPlainText(compose.HtmlBody));
        else
            rendered = Render(compose.Markdown ?? string.Empty);

        var builder = new BodyBuilder
        {
            TextBody = rendered.PlainText,
            HtmlBody = rendered.Html
        };

        foreach (var attachment in compose.Attachments ?? new List<AttachmentPayload>())
        {
            if (string.IsNullOrWhiteSpace(attachment.FileName) || string.IsNullOrWhiteSpace(attachment.Base64))
                continue;
            var bytes = Convert.FromBase64String(attachment.Base64);
            var contentType = ContentType.TryParse(attachment.ContentType, out var parsed)
                ? parsed
                : ContentType.Parse("application/octet-stream");
            builder.Attachments.Add(attachment.FileName, bytes, contentType);
        }

        message.Body = builder.ToMessageBody();
        return message;
    }

    private static void AddAddresses(InternetAddressList list, IEnumerable<string>? addresses)
    {
        foreach (var raw in addresses ?? Enumerable.Empty<string>())
        {
            var value = raw?.Trim();
            if (string.IsNullOrWhiteSpace(value))
                continue;
            if (MailboxAddress.TryParse(value, out var mailbox))
                list.Add(mailbox);
            else
                throw new ArgumentException($"无效的邮箱地址：{value}");
        }
    }

    private static string WrapDocument(string bodyHtml) =>
        "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body>" + bodyHtml + "</body></html>";

    private static string SanitizeMarkdown(string markdown)
    {
        // 移除脚本/样式/iframe 块，阻断原始 HTML 注入
        var cleaned = DangerousBlockRegex().Replace(markdown, string.Empty);
        cleaned = InlineEventHandlerRegex().Replace(cleaned, string.Empty);
        return cleaned;
    }

    public static string ToPlainTextFallback(string html) => ToPlainText(html);

    private static string ToPlainText(string html)
    {
        var text = Regex.Replace(html, @"<a\s+[^>]*href=""([^""]+)""[^>]*>([\s\S]*?)</a>",
            m => $"{m.Groups[2].Value} ({WebUtility.HtmlDecode(m.Groups[1].Value)})", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"<br\s*/?>|</(p|div|li|h[1-6]|tr|blockquote|pre)>", "\n", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"<style[\s\S]*?</style>|<script[\s\S]*?</script>", string.Empty, RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"<[^>]+>", string.Empty);
        text = WebUtility.HtmlDecode(text);
        text = Regex.Replace(text, @"\n{3,}", "\n\n");
        return text.Trim() + "\n";
    }

    [GeneratedRegex(@"<\s*(script|style|iframe|object|embed|form|link|meta)\b[^>]*>[\s\S]*?<\s*/\s*\1\s*>|<\s*(script|style|iframe|object|embed|link|meta)\b[^>]*/?>", RegexOptions.IgnoreCase)]
    private static partial Regex DangerousBlockRegex();

    [GeneratedRegex(@"\bon[a-z]+\s*=\s*(?:""[^""]*""|'[^']*'|[^\s>]+)|javascript\s*:", RegexOptions.IgnoreCase)]
    private static partial Regex InlineEventHandlerRegex();
}

public sealed record RenderedMail(string Html, string PlainText);
