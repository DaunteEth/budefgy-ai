import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { computeMinimumPayment, type DebtInput } from '@/lib/finance/minimums'

export async function POST(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    if (!me?.user?.id) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const body = await req.json().catch(() => ({}))
    // Minimal validation; computeMinimumPayment guards edge cases
    const input: DebtInput = {
      balance: Number(body.balance ?? 0),
      apr: Number(body.apr ?? 0),
      minPaymentMethod: String(body.min_payment_method ?? 'AMORTIZED_SCHEDULE') as any,
      minPaymentAmount: body.min_payment_amount == null ? null : Number(body.min_payment_amount),
      termMonths: body.term_months == null ? null : Number(body.term_months),
      paymentFrequency: String(body.payment_frequency ?? 'monthly') as any,
      openedDate: body.opened_date ?? null,
      maturityDate: body.maturity_date ?? null,
    }

    const result = computeMinimumPayment(input)
    return NextResponse.json({ ok: true, data: result })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to compute minimum' }, { status: 400 })
  }
}
