using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CoParent.Modules.Approvals.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMaybeAnswers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "decision_deadline",
                schema: "approvals",
                table: "change_requests",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "maybe_at",
                schema: "approvals",
                table: "change_requests",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "maybe_by_membership_id",
                schema: "approvals",
                table: "change_requests",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "maybe_reason",
                schema: "approvals",
                table: "change_requests",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "reminder_due_at",
                schema: "approvals",
                table: "change_requests",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "reminder_sent_at",
                schema: "approvals",
                table: "change_requests",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_change_requests_decision_deadline",
                schema: "approvals",
                table: "change_requests",
                column: "decision_deadline",
                filter: "status = 'Pending' AND decision_deadline IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_change_requests_decision_deadline",
                schema: "approvals",
                table: "change_requests");

            migrationBuilder.DropColumn(
                name: "decision_deadline",
                schema: "approvals",
                table: "change_requests");

            migrationBuilder.DropColumn(
                name: "maybe_at",
                schema: "approvals",
                table: "change_requests");

            migrationBuilder.DropColumn(
                name: "maybe_by_membership_id",
                schema: "approvals",
                table: "change_requests");

            migrationBuilder.DropColumn(
                name: "maybe_reason",
                schema: "approvals",
                table: "change_requests");

            migrationBuilder.DropColumn(
                name: "reminder_due_at",
                schema: "approvals",
                table: "change_requests");

            migrationBuilder.DropColumn(
                name: "reminder_sent_at",
                schema: "approvals",
                table: "change_requests");
        }
    }
}
