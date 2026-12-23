using MailLite.Core;
using Xunit;

namespace MailLite.Core.Tests;

public class ContactStoreTests
{
    [Fact]
    public void Save_Find_SoftDelete_Works()
    {
        using var store = new ContactStore(":memory:");
        var contact = store.Save(new Contact { Name = "张三", Email = "zhang@example.com", Company = "移动公司" });

        Assert.NotNull(store.GetById(contact.Id));
        Assert.Single(store.Find("zhang"));
        Assert.Single(store.Find("移动"));

        store.SoftDelete(contact.Id);
        Assert.Empty(store.GetAll());
        Assert.True(store.GetById(contact.Id)?.Deleted); // 软删除记录仍在库中，供同步传播
        Assert.Single(store.GetAll(includeDeleted: true));
    }

    [Fact]
    public void SqlParameters_PreventInjection()
    {
        using var store = new ContactStore(":memory:");
        var weird = "O'Brien'; DROP TABLE contacts; --";
        store.Save(new Contact { Name = weird, Email = "safe@example.com" });

        Assert.Single(store.GetAll());
        Assert.Single(store.Find("O'Brien"));
    }
}
