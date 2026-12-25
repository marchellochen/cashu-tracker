using Cashu.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Cashu.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();

    public DbSet<Category> Categories => Set<Category>();

    public DbSet<Expense> Expenses => Set<Expense>();

    public DbSet<Bill> Bills => Set<Bill>();

    public DbSet<BillPerson> BillPeople => Set<BillPerson>();

    public DbSet<BillItem> BillItems => Set<BillItem>();

    public DbSet<BillItemAssignment> BillItemAssignments => Set<BillItemAssignment>();

    public DbSet<BillCharge> BillCharges => Set<BillCharge>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(entity =>
        {
            entity.Property(user => user.Email).HasMaxLength(255);

            entity.Property(user => user.PasswordHash).HasMaxLength(100);

            entity.HasIndex(user => user.Email).IsUnique();
        });

        modelBuilder.Entity<Category>(entity =>
        {
            entity.Property(category => category.Name).HasMaxLength(50);

            entity.Property(category => category.Color).HasMaxLength(7);

            entity.Property(category => category.MonthlyBudget).HasPrecision(18, 2);

            entity.HasIndex(category => new { category.UserId, category.Name }).IsUnique();

            entity
                .HasOne(category => category.User)
                .WithMany(user => user.Categories)
                .HasForeignKey(category => category.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Expense>(entity =>
        {
            entity.Property(expense => expense.Amount).HasPrecision(18, 2);

            entity.Property(expense => expense.Date).HasColumnType("date");

            entity.Property(expense => expense.Note).HasMaxLength(200);

            entity.HasIndex(expense => new { expense.UserId, expense.Date });

            // A category that still has expenses cannot be deleted
            entity
                .HasOne(expense => expense.Category)
                .WithMany(category => category.Expenses)
                .HasForeignKey(expense => expense.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity
                .HasOne(expense => expense.User)
                .WithMany(user => user.Expenses)
                .HasForeignKey(expense => expense.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Bill>(entity =>
        {
            entity.Property(bill => bill.Title).HasMaxLength(100);

            entity.Property(bill => bill.Date).HasColumnType("date");

            entity.HasIndex(bill => new { bill.UserId, bill.Date });

            entity
                .HasOne(bill => bill.User)
                .WithMany(user => user.Bills)
                .HasForeignKey(bill => bill.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<BillPerson>(entity =>
        {
            entity.Property(person => person.Name).HasMaxLength(50);

            entity
                .HasOne(person => person.Bill)
                .WithMany(bill => bill.People)
                .HasForeignKey(person => person.BillId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<BillItem>(entity =>
        {
            entity.Property(item => item.Name).HasMaxLength(100);

            entity.Property(item => item.Price).HasPrecision(18, 2);

            entity
                .HasOne(item => item.Bill)
                .WithMany(bill => bill.Items)
                .HasForeignKey(item => item.BillId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<BillItemAssignment>(entity =>
        {
            entity.HasKey(assignment => new { assignment.BillItemId, assignment.BillPersonId });

            entity
                .HasOne(assignment => assignment.Item)
                .WithMany(item => item.Assignments)
                .HasForeignKey(assignment => assignment.BillItemId)
                .OnDelete(DeleteBehavior.Cascade);

            entity
                .HasOne(assignment => assignment.Person)
                .WithMany()
                .HasForeignKey(assignment => assignment.BillPersonId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<BillCharge>(entity =>
        {
            entity.Property(charge => charge.Label).HasMaxLength(50);

            entity.Property(charge => charge.Amount).HasPrecision(18, 2);

            // Stored as text ("Equal" / "Proportional") so the table is readable
            entity.Property(charge => charge.Mode).HasConversion<string>().HasMaxLength(20);

            entity
                .HasOne(charge => charge.Bill)
                .WithMany(bill => bill.Charges)
                .HasForeignKey(charge => charge.BillId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
