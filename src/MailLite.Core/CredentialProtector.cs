using System.Security.Cryptography;
using System.Text;

namespace MailLite.Core;

/// <summary>
/// Windows 下使用 DPAPI（CurrentUser 范围）加密邮箱密码与 GitHub Token，密文与当前 Windows 用户绑定。
/// 非 Windows 仅用于开发/测试：使用用户目录下随机生成的用户级密钥做 AES-GCM 加密。
/// </summary>
public static class CredentialProtector
{
    private const string DpapiPrefix = "DPAPI:";
    private const string AesPrefix = "AES:";

    public static string Protect(string plain)
    {
        if (string.IsNullOrEmpty(plain)) return string.Empty;
        if (OperatingSystem.IsWindows())
        {
            var bytes = ProtectedData.Protect(Encoding.UTF8.GetBytes(plain), null, DataProtectionScope.CurrentUser);
            return DpapiPrefix + Convert.ToBase64String(bytes);
        }
        return AesPrefix + Convert.ToBase64String(AesGcmEncrypt(Encoding.UTF8.GetBytes(plain)));
    }

    public static string Unprotect(string cipher)
    {
        if (string.IsNullOrEmpty(cipher)) return string.Empty;
        if (cipher.StartsWith(DpapiPrefix, StringComparison.Ordinal))
        {
            if (!OperatingSystem.IsWindows())
                throw new PlatformNotSupportedException("DPAPI 凭据仅可在 Windows 上解密");
            var bytes = ProtectedData.Unprotect(
                Convert.FromBase64String(cipher[DpapiPrefix.Length..]), null, DataProtectionScope.CurrentUser);
            return Encoding.UTF8.GetString(bytes);
        }
        if (cipher.StartsWith(AesPrefix, StringComparison.Ordinal))
            return Encoding.UTF8.GetString(AesGcmDecrypt(Convert.FromBase64String(cipher[AesPrefix.Length..])));
        return cipher; // 兼容历史明文配置
    }

    private static byte[] GetDevKey()
    {
        var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MailLite");
        Directory.CreateDirectory(dir);
        var path = Path.Combine(dir, ".dev.key");
        if (File.Exists(path)) return Convert.FromBase64String(File.ReadAllText(path).Trim());
        var key = RandomNumberGenerator.GetBytes(32);
        File.WriteAllText(path, Convert.ToBase64String(key));
        if (!OperatingSystem.IsWindows())
        {
            try { File.SetUnixFileMode(path, UnixFileMode.UserRead | UnixFileMode.UserWrite); } catch { }
        }
        return key;
    }

    private static byte[] AesGcmEncrypt(byte[] plain)
    {
        var nonce = RandomNumberGenerator.GetBytes(12);
        var cipher = new byte[plain.Length];
        var tag = new byte[16];
        using var aes = new AesGcm(GetDevKey(), 16);
        aes.Encrypt(nonce, plain, cipher, tag);
        return nonce.Concat(tag).Concat(cipher).ToArray();
    }

    private static byte[] AesGcmDecrypt(byte[] data)
    {
        if (data.Length < 28) throw new InvalidOperationException("凭据格式无效");
        var nonce = data[..12];
        var tag = data[12..28];
        var cipher = data[28..];
        var plain = new byte[cipher.Length];
        using var aes = new AesGcm(GetDevKey(), 16);
        aes.Decrypt(nonce, cipher, tag, plain);
        return plain;
    }
}
