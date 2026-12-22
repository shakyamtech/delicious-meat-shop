import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { embedGalleryInDescription } from '@/lib/productGallery';

async function uploadToInventoryBucket(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  const ext = file.name.split('.').pop() || 'jpg';
  const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;

  const { error: uploadError } = await supabaseAdmin
    .storage
    .from('inventory')
    .upload(fileName, bytes, {
      contentType: file.type || 'image/jpeg',
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data: publicUrlData } = supabaseAdmin
    .storage
    .from('inventory')
    .getPublicUrl(fileName);

  return publicUrlData.publicUrl;
}

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from('products')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const products = data.map((p: any) => ({
      ...p,
      salesCount: p.sales_count
    }));

    return NextResponse.json(products);
  } catch (error) {
    console.error("Fetch products err:", error);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const name = formData.get('name') as string;
    const category = formData.get('category') as string;
    const price = formData.get('price') as string;
    const cost = formData.get('cost') as string;
    const stock = formData.get('stock') as string;
    const description = formData.get('description') as string;
    const sizes = formData.get('sizes') as string;
    const file = formData.get('image') as File | null;
    const extraFiles = formData.getAll('images').filter((f): f is File => f instanceof File && f.size > 0);
    const existingGalleryRaw = formData.get('existingGallery') as string | null;
    const mainImageIndexRaw = formData.get('mainImageIndex') as string | null;
    const galleryOrderRaw = formData.get('galleryOrder') as string | null;

    let imageUrl = "";
    const uploadedNewUrls: string[] = [];

    if (file && typeof file !== 'string' && file.size > 0) {
      imageUrl = await uploadToInventoryBucket(file);
    }

    for (const f of extraFiles) {
      const url = await uploadToInventoryBucket(f);
      uploadedNewUrls.push(url);
    }

    let finalGallery: string[] | null = null;
    if (galleryOrderRaw) {
      try {
        const order = JSON.parse(galleryOrderRaw) as string[];
        if (Array.isArray(order)) {
          finalGallery = order
            .map((token) => {
              if (token.startsWith('existing:')) return token.slice('existing:'.length);
              if (token.startsWith('new:')) {
                const idx = Number(token.slice('new:'.length));
                return uploadedNewUrls[idx] || '';
              }
              return '';
            })
            .filter(Boolean);
        }
      } catch {
        finalGallery = null;
      }
    } else if (existingGalleryRaw || uploadedNewUrls.length > 0) {
      let existing: string[] = [];
      if (existingGalleryRaw) {
        try {
          const parsed = JSON.parse(existingGalleryRaw);
          if (Array.isArray(parsed)) existing = parsed.filter((u) => typeof u === 'string');
        } catch {
          existing = [];
        }
      }
      finalGallery = [...existing, ...uploadedNewUrls];
    }

    if (finalGallery && finalGallery.length > 0) {
      const mainIdx = mainImageIndexRaw ? Math.max(0, Math.min(finalGallery.length - 1, Number(mainImageIndexRaw))) : 0;
      imageUrl = finalGallery[mainIdx];
    }

    const id = formData.get('id') as string;

    if (id) {
      const updates: any = {};
      if (name) updates.name = name;
      if (category) updates.category = category;
      if (price) updates.price = Number(price);
      if (cost) updates.cost = Number(cost);
      if (stock) updates.stock = Number(stock);
      if (sizes !== null && sizes !== undefined) updates.sizes = sizes;
      if (imageUrl) updates.image = imageUrl;

      if (finalGallery !== null) {
        let baseDesc = description;
        if (baseDesc === null || baseDesc === undefined) {
          const { data: existingProd } = await supabaseAdmin
            .from('products')
            .select('description')
            .eq('id', id)
            .single();
          baseDesc = existingProd?.description || '';
        }
        updates.description = embedGalleryInDescription(baseDesc, finalGallery);
      } else if (description !== null && description !== undefined) {
        updates.description = description;
      }

      const { data, error } = await supabaseAdmin
        .from('products')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return NextResponse.json(data, { status: 200 });
    } else {
      const finalDesc = finalGallery !== null
        ? embedGalleryInDescription(description || '', finalGallery)
        : (description || '');

      const { data, error } = await supabaseAdmin
        .from('products')
        .insert([{
          name,
          category,
          price: Number(price),
          cost: Number(cost) || 0,
          image: imageUrl || "/placeholder.svg",
          stock: Number(stock) || 10,
          description: finalDesc,
          sizes: sizes || "",
          sales_count: 0,
          created_at: new Date().toISOString()
        }])
        .select()
        .single();

      if (error) throw error;
      return NextResponse.json(data, { status: 201 });
    }
  } catch (error) {
    console.error("Save product err:", error);
    return NextResponse.json({ error: 'Failed to save product' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get('id');

    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    const { error } = await supabaseAdmin
      .from('products')
      .delete()
      .eq('id', id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete product err:", error);
    return NextResponse.json({ error: 'Failed to delete product' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { id, name, category, stock, cost, price, sizes, salesCount, description } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    const updates: any = {};
    if (name !== undefined) updates.name = name;
    if (category !== undefined) updates.category = category;
    if (stock !== undefined) updates.stock = Number(stock);
    if (cost !== undefined) updates.cost = Number(cost);
    if (price !== undefined) updates.price = Number(price);
    if (sizes !== undefined) updates.sizes = sizes;
    if (salesCount !== undefined) updates.sales_count = Number(salesCount);
    if (description !== undefined) updates.description = description;

    const { data, error } = await supabaseAdmin
      .from('products')
      .update(updates)
      .eq('id', id)
      .select();

    if (error) throw error;
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Update product stock err:", error);
    return NextResponse.json({ error: 'Failed to update stock' }, { status: 500 });
  }
}
