using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CoParent.Modules.Calendar.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMaybeAnswers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "expired_unconfirmed",
                schema: "calendar",
                table: "events",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "maybe_deadline",
                schema: "calendar",
                table: "events",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "maybe_reason",
                schema: "calendar",
                table: "events",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "expired_unconfirmed",
                schema: "calendar",
                table: "events");

            migrationBuilder.DropColumn(
                name: "maybe_deadline",
                schema: "calendar",
                table: "events");

            migrationBuilder.DropColumn(
                name: "maybe_reason",
                schema: "calendar",
                table: "events");
        }
    }
}
