using Microsoft.Data.Sqlite;

namespace MailLite.Core;

public sealed class ContactStore : IDisposable
{
    private readonly SqliteConnection _connection;

    public ContactStore(string dbPath)
    {
        var isMemory = dbPath == ":memory:";
        // 禁用连接池：Windows 上池化连接 Dispose 后仍持有文件句柄，导致数据文件无法删除/清理
        _connection = new SqliteConnection($"Data Source={dbPath};Pooling=False");
        _connection.Open();
        if (!isMemory)
        {
            using var pragma = _connection.CreateCommand();
            pragma.CommandText = "PRAGMA journal_mode=WAL;";
            pragma.ExecuteNonQuery();
        }
        Initialize();
    }

    private void Initialize()
    {
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = """
            CREATE TABLE IF NOT EXISTS contacts (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL DEFAULT '',
                phone TEXT NOT NULL DEFAULT '',
                company TEXT NOT NULL DEFAULT '',
                note TEXT NOT NULL DEFAULT '',
                grp TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL,
                deleted INTEGER NOT NULL DEFAULT 0
            );
            CREATE INDEX IF NOT EXISTS idx_contacts_updated ON contacts(updated_at);
            CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email);
            """;
        cmd.ExecuteNonQuery();
    }

    public List<Contact> GetAll(bool includeDeleted = false)
    {
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = includeDeleted
            ? "SELECT * FROM contacts ORDER BY updated_at DESC;"
            : "SELECT * FROM contacts WHERE deleted = 0 ORDER BY name COLLATE NOCASE;";
        return ReadContacts(cmd);
    }

    public Contact? GetById(string id)
    {
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = "SELECT * FROM contacts WHERE id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        return ReadContacts(cmd).FirstOrDefault();
    }

    public Contact Save(Contact contact)
    {
        if (string.IsNullOrWhiteSpace(contact.Id))
            contact.Id = Guid.NewGuid().ToString("N");
        if (string.IsNullOrWhiteSpace(contact.Name) && string.IsNullOrWhiteSpace(contact.Email))
            throw new ArgumentException("联系人姓名与邮箱不能同时为空");
        contact.UpdatedAt = DateTime.UtcNow;
        contact.Deleted = false;

        using var cmd = _connection.CreateCommand();
        cmd.CommandText = """
            INSERT INTO contacts (id, name, email, phone, company, note, grp, updated_at, deleted)
            VALUES ($id, $name, $email, $phone, $company, $note, $grp, $updated, 0)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                email = excluded.email,
                phone = excluded.phone,
                company = excluded.company,
                note = excluded.note,
                grp = excluded.grp,
                updated_at = excluded.updated_at,
                deleted = 0;
            """;
        BindContact(cmd, contact);
        cmd.ExecuteNonQuery();
        return contact;
    }

    public void SoftDelete(string id)
    {
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = "UPDATE contacts SET deleted = 1, updated_at = $updated WHERE id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$updated", DateTime.UtcNow.ToString("O"));
        cmd.ExecuteNonQuery();
    }

    public void UpsertRemote(Contact contact)
    {
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = """
            INSERT INTO contacts (id, name, email, phone, company, note, grp, updated_at, deleted)
            VALUES ($id, $name, $email, $phone, $company, $note, $grp, $updated, $deleted)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                email = excluded.email,
                phone = excluded.phone,
                company = excluded.company,
                note = excluded.note,
                grp = excluded.grp,
                updated_at = excluded.updated_at,
                deleted = excluded.deleted;
            """;
        BindContact(cmd, contact);
        cmd.Parameters.AddWithValue("$deleted", contact.Deleted ? 1 : 0);
        cmd.ExecuteNonQuery();
    }

    public List<Contact> Find(string keyword)
    {
        if (string.IsNullOrWhiteSpace(keyword))
            return GetAll();
        using var cmd = _connection.CreateCommand();
        cmd.CommandText = """
            SELECT * FROM contacts WHERE deleted = 0
              AND (name LIKE $kw OR email LIKE $kw OR company LIKE $kw OR grp LIKE $kw)
            ORDER BY name COLLATE NOCASE;
            """;
        cmd.Parameters.AddWithValue("$kw", $"%{keyword.Trim()}%");
        return ReadContacts(cmd);
    }

    private static void BindContact(SqliteCommand cmd, Contact c)
    {
        cmd.Parameters.AddWithValue("$id", c.Id);
        cmd.Parameters.AddWithValue("$name", c.Name ?? string.Empty);
        cmd.Parameters.AddWithValue("$email", c.Email ?? string.Empty);
        cmd.Parameters.AddWithValue("$phone", c.Phone ?? string.Empty);
        cmd.Parameters.AddWithValue("$company", c.Company ?? string.Empty);
        cmd.Parameters.AddWithValue("$note", c.Note ?? string.Empty);
        cmd.Parameters.AddWithValue("$grp", c.Group ?? string.Empty);
        cmd.Parameters.AddWithValue("$updated", (c.UpdatedAt == default ? DateTime.UtcNow : c.UpdatedAt).ToString("O"));
    }

    private static List<Contact> ReadContacts(SqliteCommand cmd)
    {
        var list = new List<Contact>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new Contact
            {
                Id = reader.GetString(0),
                Name = reader.GetString(1),
                Email = reader.GetString(2),
                Phone = reader.GetString(3),
                Company = reader.GetString(4),
                Note = reader.GetString(5),
                Group = reader.GetString(6),
                UpdatedAt = DateTime.TryParse(reader.GetString(7), out var dt)
                    ? dt.ToUniversalTime()
                    : DateTime.UtcNow,
                Deleted = reader.GetInt32(8) != 0
            });
        }
        return list;
    }

    public void Dispose() => _connection.Dispose();
}
