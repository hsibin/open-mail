using System.Text;
using MailLite.Core;
using MimeKit;
using Xunit;

namespace MailLite.Core.Tests;

public class MarkdownMailRendererTests
{
    [Fact]
    public void Render_ConvertsCommonMarkdownToInlineStyledEmailHtml()
    {
        var md = """
            # 周报标题

            这是**加粗**和[链接](https://example.com)的一段文字。

            - 第一项
            - 第二项

            | 项目 | 数值 |
            | --- | --- |
            | A | 1 |

            > 引用内容

            ```csharp
            Console.WriteLine("hi");
            ```
            """;

        var result = MarkdownMailRenderer.Render(md);

        Assert.Contains("<h1", result.Html);
        Assert.Contains("周报标题", result.Html);
        Assert.Contains("<strong", result.Html);
        Assert.Contains("href=\"https://example.com\"", result.Html);
        Assert.Contains("<table", result.Html);
        Assert.Contains("<blockquote", result.Html);
        Assert.Contains("<pre", result.Html);
        Assert.Contains("style=", result.Html);
        Assert.DoesNotContain("<style", result.Html, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("class=", result.Html, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("周报标题", result.PlainText);
        Assert.Contains("https://example.com", result.PlainText);
    }

    [Fact]
    public void Render_StripsScriptsAndEventHandlers()
    {
        var md = "<script>alert('x')</script>\n\n[点我](javascript:alert(1)) <img src=x onerror=alert(1)>\n\n正常内容";
        var result = MarkdownMailRenderer.Render(md);

        Assert.DoesNotContain("<script", result.Html, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("onerror", result.Html, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("javascript:", result.Html, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("正常内容", result.Html);
    }

    [Fact]
    public void BuildMimeMessage_ProducesAlternativeBodyWithPlainAndHtml()
    {
        var account = new MailAccount
        {
            Email = "sender@example.com",
            DisplayName = "测试发件人",
            Password = "secret",
            SmtpHost = "smtp.example.com"
        };
        var compose = new ComposeMail
        {
            To = new List<string> { "receiver@example.com", "张三 <zhang@example.com>" },
            Subject = "Markdown 测试",
            Markdown = "# 你好\n\n**正文**",
            Attachments = new List<AttachmentPayload>
            {
                new()
                {
                    FileName = "note.txt",
                    Base64 = Convert.ToBase64String(Encoding.UTF8.GetBytes("hello attachment")),
                    ContentType = "text/plain"
                }
            }
        };

        var message = MarkdownMailRenderer.BuildMimeMessage(account, compose);

        Assert.Equal("Markdown 测试", message.Subject);
        Assert.Equal(2, message.To.Mailboxes.Count());
        var multipart = Assert.IsType<Multipart>(message.Body);
        Assert.Contains("mixed", multipart.ContentType.MimeType, StringComparison.OrdinalIgnoreCase);
        Assert.Contains(multipart.OfType<Multipart>(),
            mp => mp.ContentType.MimeType.Contains("alternative", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(message.BodyParts.OfType<TextPart>(), p => p.IsHtml && p.Text.Contains("你好"));
        Assert.Contains(message.BodyParts.OfType<TextPart>(), p => !p.IsHtml && p.Text.Contains("你好"));
        var attachments = message.Attachments.Cast<MimePart>().ToList();
        Assert.Single(attachments);
        Assert.Equal("note.txt", attachments.First().FileName);
    }

    [Fact]
    public void BuildMimeMessage_RejectsEmptyRecipients()
    {
        var account = new MailAccount { Email = "a@b.com", Password = "p", SmtpHost = "smtp.b.com" };
        Assert.Throws<ArgumentException>(() => MarkdownMailRenderer.BuildMimeMessage(account, new ComposeMail
        {
            Subject = "x",
            Markdown = "y"
        }));
    }
}
