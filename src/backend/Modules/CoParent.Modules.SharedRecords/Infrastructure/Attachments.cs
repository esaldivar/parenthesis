using CoParent.Infrastructure.Storage;
using Microsoft.Extensions.Options;

namespace CoParent.Modules.SharedRecords.Infrastructure;

/// <summary>Where payment attachments are kept (#477): a private blob container, separate from event photos.</summary>
internal sealed class AttachmentOptions
{
    public const string Section = "SharedRecords";

    /// <summary>The storage account's blob endpoint, reached with the app's managed identity (Azure).</summary>
    public Uri? BlobServiceUri { get; set; }

    /// <summary>A connection string instead of <see cref="BlobServiceUri"/>: Azurite locally and in tests only.</summary>
    public string? ConnectionString { get; set; }

    public string ContainerName { get; set; } = "shared-records";

    /// <summary>How often files of removed reports are deleted.</summary>
    public TimeSpan CleanupInterval { get; set; } = TimeSpan.FromHours(1);
}

/// <summary>Private storage for payment attachments. Nothing in it is public; the API serves every read.</summary>
internal interface IAttachmentStore
{
    bool IsConfigured { get; }

    Task PutAsync(string path, byte[] content, string contentType, CancellationToken cancellationToken);

    /// <summary>The file, or null when it isn't there.</summary>
    Task<Stream?> OpenAsync(string path, CancellationToken cancellationToken);

    Task DeleteAsync(string path, CancellationToken cancellationToken);
}

/// <summary>The Shared records container (<see cref="PrivateBlobContainer"/>).</summary>
internal sealed class AzureBlobAttachmentStore(IOptions<AttachmentOptions> options) : IAttachmentStore, IDisposable
{
    private readonly PrivateBlobContainer _container = new(
        options.Value.ConnectionString, options.Value.BlobServiceUri, options.Value.ContainerName);

    public bool IsConfigured => _container.IsConfigured;

    public void Dispose() => _container.Dispose();

    public Task PutAsync(string path, byte[] content, string contentType, CancellationToken cancellationToken) =>
        _container.PutAsync(path, content, contentType, cancellationToken);

    public Task<Stream?> OpenAsync(string path, CancellationToken cancellationToken) => _container.OpenAsync(path, cancellationToken);

    public Task DeleteAsync(string path, CancellationToken cancellationToken) => _container.DeleteAsync(path, cancellationToken);
}

/// <summary>The file types a payment attachment may be, told apart by their content, never by name or browser label.</summary>
internal static class AttachmentFiles
{
    public static readonly IReadOnlyDictionary<string, string> Extensions = new Dictionary<string, string>
    {
        ["application/pdf"] = "pdf",
        ["image/png"] = "png",
        ["image/jpeg"] = "jpg",
    };

    /// <summary>The file's type when it's a PDF, PNG or JPEG; otherwise null.</summary>
    public static string? Detect(ReadOnlySpan<byte> content)
    {
        if (content.StartsWith("%PDF-"u8))
        {
            return "application/pdf";
        }

        if (content.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
        {
            return "image/png";
        }

        return content.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]) ? "image/jpeg" : null;
    }

    /// <summary>
    /// What a refused file is, as one of a fixed set of names, for the logs. Never returns any of the file's bytes,
    /// which may be the parent's own content.
    /// </summary>
    public static string Classify(ReadOnlySpan<byte> content)
    {
        if (content.Length >= 12 && content.Slice(4, 4).SequenceEqual("ftyp"u8))
        {
            var brand = content.Slice(8, 4);
            if (brand.SequenceEqual("heic"u8) || brand.SequenceEqual("heix"u8) || brand.SequenceEqual("hevc"u8)
                || brand.SequenceEqual("hevx"u8) || brand.SequenceEqual("heim"u8) || brand.SequenceEqual("heis"u8)
                || brand.SequenceEqual("mif1"u8) || brand.SequenceEqual("msf1"u8))
            {
                return "heic";
            }

            return brand.SequenceEqual("avif"u8) || brand.SequenceEqual("avis"u8) ? "avif" : "other-iso-media";
        }

        if (content.Length >= 12 && content.StartsWith("RIFF"u8) && content.Slice(8, 4).SequenceEqual("WEBP"u8))
        {
            return "webp";
        }

        if (content.StartsWith("GIF8"u8))
        {
            return "gif";
        }

        if (content.StartsWith((ReadOnlySpan<byte>)[0x49, 0x49, 0x2A, 0x00]) || content.StartsWith((ReadOnlySpan<byte>)[0x4D, 0x4D, 0x00, 0x2A]))
        {
            return "tiff";
        }

        return content.StartsWith("PK"u8) ? "zip" : "unknown";
    }
}
