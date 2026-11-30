using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CoParent.Modules.Memories.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddGoogleAccount : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "google_account_email",
                schema: "memories",
                table: "google_photos_connections",
                type: "character varying(320)",
                maxLength: 320,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "google_account_id",
                schema: "memories",
                table: "google_photos_connections",
                type: "character varying(255)",
                maxLength: 255,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "google_account_email",
                schema: "memories",
                table: "google_photos_connections");

            migrationBuilder.DropColumn(
                name: "google_account_id",
                schema: "memories",
                table: "google_photos_connections");
        }
    }
}
