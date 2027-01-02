import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getJakartaDateKey, getJakartaDateKeysBack } from "@/lib/timezone";
import type { RowDataPacket } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const daysParam = Number(searchParams.get("days") || 7);
    const rangeDays = [1, 7, 14, 30].includes(daysParam) ? daysParam : 7;
    const branchId = searchParams.get("branchId")?.trim();

    const today = getJakartaDateKey();
    const dateKeys = getJakartaDateKeysBack(rangeDays);
    const startDate = dateKeys[0];

    const branchClause = branchId && branchId !== "*" ? " AND t.branch_id = ?" : "";
    const branchParams = branchId && branchId !== "*" ? [branchId] : [];

    // 1. Transaksi & omzet hari ini (WIB)
    const [todayRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS count, COALESCE(SUM(t.total_price), 0) AS revenue
       FROM transactions t
       WHERE t.tenant_id = ? AND t.date_key = ? AND t.status = 'completed'${branchClause}`,
      [session.tenantId, today, ...branchParams],
    );

    // 2. Profit hari ini (berdasarkan HPP / cost_price snapshot di transaction_items)
    const [todayProfitRows] = await pool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM((ti.price - COALESCE(ti.cost_price, 0)) * ti.qty), 0) AS gross_profit
       FROM transaction_items ti
       JOIN transactions t ON t.id = ti.transaction_id
       WHERE t.tenant_id = ? AND t.date_key = ? AND t.status = 'completed'${branchClause}`,
      [session.tenantId, today, ...branchParams],
    );

    const todayRevenue = Number(todayRows[0]?.revenue ?? 0);
    const todayTransactions = Number(todayRows[0]?.count ?? 0);
    const todayProfit = Number(todayProfitRows[0]?.gross_profit ?? 0);

    // 3. Tren harian dalam rentang tanggal (omzet & transaksi)
    const [trendRevRows] = await pool.query<RowDataPacket[]>(
      `SELECT t.date_key, COUNT(*) AS trx_count, COALESCE(SUM(t.total_price), 0) AS revenue
       FROM transactions t
       WHERE t.tenant_id = ? AND t.date_key >= ? AND t.date_key <= ? AND t.status = 'completed'${branchClause}
       GROUP BY t.date_key
       ORDER BY t.date_key ASC`,
      [session.tenantId, startDate, today, ...branchParams],
    );

    const [trendProfitRows] = await pool.query<RowDataPacket[]>(
      `SELECT t.date_key, COALESCE(SUM((ti.price - COALESCE(ti.cost_price, 0)) * ti.qty), 0) AS profit
       FROM transaction_items ti
       JOIN transactions t ON t.id = ti.transaction_id
       WHERE t.tenant_id = ? AND t.date_key >= ? AND t.date_key <= ? AND t.status = 'completed'${branchClause}
       GROUP BY t.date_key`,
      [session.tenantId, startDate, today, ...branchParams],
    );

    const revMap = new Map<string, { revenue: number; transactions: number }>();
    for (const r of trendRevRows) {
      revMap.set(r.date_key, {
        revenue: Number(r.revenue ?? 0),
        transactions: Number(r.trx_count ?? 0),
      });
    }
    const profitMap = new Map<string, number>();
    for (const r of trendProfitRows) {
      profitMap.set(r.date_key, Number(r.profit ?? 0));
    }

    const dailyTrend = dateKeys.map((dk) => {
      const revEntry = revMap.get(dk);
      const [, mm, dd] = dk.split("-");
      return {
        date: dk,
        label: `${dd}/${mm}`,
        revenue: revEntry?.revenue ?? 0,
        profit: profitMap.get(dk) ?? 0,
        transactions: revEntry?.transactions ?? 0,
      };
    });

    const rangeRevenue = dailyTrend.reduce((s, d) => s + d.revenue, 0);
    const rangeProfit = dailyTrend.reduce((s, d) => s + d.profit, 0);
    const rangeTransactions = dailyTrend.reduce((s, d) => s + d.transactions, 0);

    // 4. Breakdown metode pembayaran dalam rentang tanggal
    const [payRows] = await pool.query<RowDataPacket[]>(
      `SELECT t.payment_method, COUNT(*) AS count, COALESCE(SUM(t.total_price), 0) AS revenue
       FROM transactions t
       WHERE t.tenant_id = ? AND t.date_key >= ? AND t.date_key <= ? AND t.status = 'completed'${branchClause}
       GROUP BY t.payment_method
       ORDER BY revenue DESC`,
      [session.tenantId, startDate, today, ...branchParams],
    );

    // 5. Produk stok rendah (count + daftar 6 produk terendah)
    const [lowStockRows] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS count FROM products WHERE tenant_id = ? AND total_stock <= 10 AND is_active = TRUE",
      [session.tenantId],
    );

    const [lowStockItems] = await pool.query<RowDataPacket[]>(
      `SELECT id, name, total_stock, category_name
       FROM products
       WHERE tenant_id = ? AND total_stock <= 10 AND is_active = TRUE
       ORDER BY total_stock ASC, name ASC
       LIMIT 6`,
      [session.tenantId],
    );

    // 6. Top produk dalam rentang tanggal
    const [topRows] = await pool.query<RowDataPacket[]>(
      `SELECT ti.name,
              SUM(ti.qty) AS total_qty,
              SUM(ti.subtotal) AS total_revenue,
              COALESCE(SUM((ti.price - COALESCE(ti.cost_price, 0)) * ti.qty), 0) AS total_profit
       FROM transaction_items ti
       JOIN transactions t ON t.id = ti.transaction_id
       WHERE t.tenant_id = ? AND t.date_key >= ? AND t.date_key <= ? AND t.status = 'completed'${branchClause}
       GROUP BY ti.product_id, ti.name
       ORDER BY total_qty DESC
       LIMIT 5`,
      [session.tenantId, startDate, today, ...branchParams],
    );

    // 7. Transaksi terakhir
    const [recentRows] = await pool.query<RowDataPacket[]>(
      `SELECT t.* FROM transactions t WHERE t.tenant_id = ?${branchClause} ORDER BY t.created_at DESC LIMIT 6`,
      [session.tenantId, ...branchParams],
    );

    const recentIds = recentRows.map((r) => r.id);
    const itemsMap: Record<string, RowDataPacket[]> = {};

    if (recentIds.length > 0) {
      const [itemRows] = await pool.query<RowDataPacket[]>(
        `SELECT * FROM transaction_items WHERE transaction_id IN (${recentIds.map(() => "?").join(",")})`,
        recentIds,
      );
      for (const item of itemRows) {
        if (!itemsMap[item.transaction_id]) {
          itemsMap[item.transaction_id] = [];
        }
        itemsMap[item.transaction_id].push(item);
      }
    }

    return NextResponse.json({
      todayRevenue,
      todayProfit,
      todayTransactions,
      averageTransaction: todayTransactions > 0 ? todayRevenue / todayTransactions : 0,
      lowStockCount: Number(lowStockRows[0]?.count ?? 0),
      rangeDays,
      rangeRevenue,
      rangeProfit,
      rangeTransactions,
      dailyTrend,
      paymentBreakdown: payRows.map((r) => ({
        method: r.payment_method,
        count: Number(r.count),
        revenue: Number(r.revenue),
      })),
      lowStockItems: lowStockItems.map((r) => ({
        id: r.id,
        name: r.name,
        stock: Number(r.total_stock ?? 0),
        categoryName: r.category_name ?? "",
      })),
      topProducts: topRows.map((r) => ({
        name: r.name,
        qty: Number(r.total_qty),
        revenue: Number(r.total_revenue),
        profit: Number(r.total_profit ?? 0),
      })),
      recentTransactions: recentRows.map((r) => ({
        id: r.id,
        invoiceCode: r.invoice_code,
        branchId: r.branch_id,
        userId: r.user_id,
        userName: r.user_name,
        subtotal: Number(r.subtotal ?? r.total_price),
        taxAmount: Number(r.tax_amount ?? 0),
        discountAmount: Number(r.discount_amount ?? 0),
        totalPrice: Number(r.total_price),
        paidAmount: Number(r.paid_amount),
        changeAmount: Number(r.change_amount),
        paymentMethod: r.payment_method,
        status: r.status,
        customerName: r.customer_name ?? null,
        items: (itemsMap[r.id] ?? []).map((item) => ({
          productId: item.product_id,
          name: item.name,
          price: Number(item.price),
          qty: item.qty,
          subtotal: Number(item.subtotal),
        })),
        dateKey: r.date_key,
        monthKey: r.month_key,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  } catch (error) {
    console.error("Dashboard error:", error);
    return NextResponse.json(
      { error: "Gagal memuat dashboard." },
      { status: 500 },
    );
  }
}
