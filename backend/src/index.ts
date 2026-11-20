// src/index.ts
import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ---------- Тип нормализованного объявления ----------
interface NormalizedListing {
  id: string;
  title: string;
  price: number | null;
  district: string | null;
  rooms: number | null;
  area: number | null;
  description: string | null;
  photos: string[];
  url: string | null;
}

const IMG_BASE = 'https://img.dmclk.ru';

function normalizeListing(raw: any): NormalizedListing | null {
  if (!raw || typeof raw !== 'object') return null;

  const address = raw.address ?? {};
  const seoParts: any[] = raw.seo_info?.display_name_parts ?? [];

  // Название — короткий адрес или собранное из seo-частей
  const titleFromSeo = seoParts
    .map((p) => p?.title)
    .filter(Boolean)
    .join(', ');
  const title =
    address.short_display_name ??
    (titleFromSeo || address.name || 'Без названия');

  // Район — locality.name (например, "пос. Акулово") или последняя часть seo-пути
  const district =
    address.locality?.name ??
    seoParts[seoParts.length - 1]?.title ??
    null;

  // Цена
  const price =
    typeof raw.price_info?.price === 'number' ? raw.price_info.price : null;

  // Комнаты / площадь
  const rooms =
    typeof raw.object_info?.rooms === 'number' ? raw.object_info.rooms : null;
  const area =
    typeof raw.object_info?.area === 'number' ? raw.object_info.area : null;

  // Описание
  const description =
    typeof raw.description === 'string' ? raw.description : null;

  // Фото — относительные пути надо префиксовать IMG_BASE
  const photos: string[] = Array.isArray(raw.photos)
    ? raw.photos
        .map((p: any) => {
          const u = typeof p === 'string' ? p : p?.url;
          if (!u) return null;
          return u.startsWith('http') ? u : IMG_BASE + u;
        })
        .filter((u: any): u is string => typeof u === 'string' && u.length > 0)
    : [];

  // Ссылка на исходное объявление
  const url = raw.id ? `https://domclick.ru/offer/${raw.id}` : null;

  return { id: String(raw.id ?? ''), title, price, district, rooms, area, description, photos, url };
}

// ---------- Эндпоинт для получения объявлений ----------
app.get('/api/get-apartments-rent', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(
      'https://main-page-api.domclick.ru/v1/personal-rec',
      {
        params: {
          region_guid: '1d1463ae-c80f-4d19-9331-a1b68a85b553',
          limit: 8, // запрашиваем больше, чтобы было что фильтровать
          offset: 0,
          client_type: 'web'
        },
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'application/json, text/plain, */*',
          Referer: 'https://domclick.ru/',
          Origin: 'https://domclick.ru',
        },
        timeout: 15_000,
      }
    );

    const payload = response.data;
    let rawItems: any[] = [];

    if (Array.isArray(payload?.result?.items)) {
      rawItems = payload.result.items;
    } else {
      console.warn('Не нашли result.items. Ключи:', Object.keys(payload));
    }

    const listings = rawItems
      .map(normalizeListing)
      .filter((x): x is NormalizedListing => x !== null);

    return res.status(200).json({ listings, total: listings.length });
  } catch (error: any) {
    console.error(
      'Ошибка при получении данных с Домклика:',
      error?.response?.status,
      error?.response?.data ?? error?.message
    );
    return res.status(500).json({
      message: 'Не удалось получить данные с Домклика',
      details: error?.message ?? 'unknown error',
    });
  }
});

// ---------- Health-check ----------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'OK' });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});