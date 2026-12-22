import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function POST(request: Request) {
  try {
    const { email, confirmText } = await request.json();

    if (confirmText !== 'RESET') {
      return NextResponse.json({ error: 'Confirmation text must be RESET' }, { status: 400 });
    }

    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: adminUser, error: authErr } = await supabaseAdmin
      .from('admins')
      .select('id, email, role')
      .eq('email', email)
      .single();

    if (authErr || !adminUser || (adminUser.email !== 'shakya.mahes@gmail.com' && adminUser.role !== 'superadmin')) {
      return NextResponse.json({ error: 'Only Super Admin can clear all transactions' }, { status: 403 });
    }

    // Delete only transaction/karobar tables — never touch products, inventory, categories, wishlist, or admins
    const tablesToClear = ['orders', 'expenses', 'return_requests', 'notifications'];
    const errors: string[] = [];

    for (const table of tablesToClear) {
      const { error } = await supabaseAdmin.from(table).delete().not('id', 'is', null);
      if (error) {
        errors.push(`${table}: ${error.message}`);
      }
    }

    // Clear uploaded payment screenshot files from the 'receipts' storage bucket
    let clearedReceipts = 0;
    try {
      while (true) {
        const { data: files, error: listError } = await supabaseAdmin.storage.from('receipts').list('', { limit: 100 });
        if (listError) {
          errors.push(`receipts storage list: ${listError.message}`);
          break;
        }
        if (!files || files.length === 0) break;
        const paths = files.map((f: any) => f.name).filter(Boolean);
        if (paths.length === 0) break;
        const { error: removeError } = await supabaseAdmin.storage.from('receipts').remove(paths);
        if (removeError) {
          errors.push(`receipts storage: ${removeError.message}`);
          break;
        }
        clearedReceipts += paths.length;
        if (files.length < 100) break;
      }
    } catch (storageErr: any) {
      console.warn('Receipts bucket cleanup skipped:', storageErr?.message || storageErr);
    }

    if (errors.length > 0) {
      return NextResponse.json({ error: `Partial failure: ${errors.join('; ')}` }, { status: 500 });
    }

    return NextResponse.json({ success: true, cleared: tablesToClear, clearedReceipts }, { status: 200 });
  } catch (error: any) {
    console.error('Reset transactions error:', error);
    return NextResponse.json({ error: error.message || 'Reset failed' }, { status: 500 });
  }
}
