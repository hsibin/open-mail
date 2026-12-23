using MailLite.Core;
using Xunit;

namespace MailLite.Core.Tests;

public class ProviderPresetsTests
{
    [Theory]
    [InlineData("user@qq.com", "qq")]
    [InlineData("user@163.com", "163")]
    [InlineData("user@139.com", "139")]
    [InlineData("user@gmail.com", "gmail")]
    [InlineData("user@outlook.com", "outlook")]
    [InlineData("user@mycompany.cn", "custom")]
    public void GuessFromEmail_ReturnsExpectedPreset(string email, string expected)
    {
        Assert.Equal(expected, ProviderPresets.GuessFromEmail(email).Id);
        Assert.NotNull(ProviderPresets.Find(expected));
    }

    [Fact]
    public void ApplyPreset_FillsAllProtocolFields()
    {
        var account = new MailAccount { Email = "me@qq.com", Password = "auth-code" };
        account.ApplyPreset(ProviderPresets.GuessFromEmail(account.Email));
        account.Validate();

        Assert.Equal("imap.qq.com", account.ImapHost);
        Assert.Equal("pop.qq.com", account.Pop3Host);
        Assert.Equal("smtp.qq.com", account.SmtpHost);
        Assert.Equal(993, account.ImapPort);
        Assert.Equal(465, account.SmtpPort);
    }
}
