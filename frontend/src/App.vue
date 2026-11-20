<!-- App.vue -->
<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import axios from 'axios';

// ---------- Типы ----------
interface Listing {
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

// ---------- Состояние ----------
const listings = ref<Listing[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

// Поиск и фильтры
const searchQuery = ref('');
const minPrice = ref<number | null>(null);
const maxPrice = ref<number | null>(null);
const roomsFilter = ref<number | 'all'>('all');
const districtFilter = ref<string>('all');

// Избранное
const favorites = ref<Listing[]>([]);
const showFavoritesOnly = ref(false);

// Модальное окно
const selectedListing = ref<Listing | null>(null);

// ---------- Загрузка данных ----------
async function loadListings() {
  loading.value = true;
  error.value = null;
  try {
    const { data } = await axios.get<{ listings: Listing[]; total: number }>(
      'http://localhost:3000/api/get-apartments-rent'
    );
    listings.value = data.listings ?? [];
  } catch (e: any) {
    error.value =
      e?.response?.data?.message ??
      e?.message ??
      'Не удалось загрузить объявления';
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  // Восстанавливаем избранное из localStorage
  try {
    const saved = localStorage.getItem('rent-favorites');
    if (saved) favorites.value = JSON.parse(saved);
  } catch {
    // ignore
  }
  loadListings();
});

// Сохраняем избранное при любом изменении
watch(
  favorites,
  (val) => {
    try {
      localStorage.setItem('rent-favorites', JSON.stringify(val));
    } catch {
      // ignore
    }
  },
  { deep: true }
);

// ---------- Список районов для фильтра ----------
const allDistricts = computed(() => {
  const set = new Set<string>();
  for (const item of listings.value) {
    if (item.district) set.add(item.district);
  }
  return Array.from(set).sort();
});

// ---------- Фильтрация и поиск ----------
const filteredListings = computed(() => {
  let result = listings.value;

  // Фильтр «только избранное»
  if (showFavoritesOnly.value) {
    const ids = new Set(favorites.value.map((f) => f.id));
    result = result.filter((item) => ids.has(item.id));
  }

  // Поиск по названию
  const q = searchQuery.value.trim().toLowerCase();
  if (q) {
    result = result.filter((item) =>
      (item.title ?? '').toLowerCase().includes(q)
    );
  }

  // Цена от / до (null-safe)
  if (minPrice.value !== null && minPrice.value !== undefined) {
    result = result.filter(
      (item) => item.price !== null && item.price >= minPrice.value!
    );
  }
  if (maxPrice.value !== null && maxPrice.value !== undefined) {
    result = result.filter(
      (item) => item.price !== null && item.price <= maxPrice.value!
    );
  }

  // Комнаты
  if (roomsFilter.value !== 'all') {
    result = result.filter((item) => item.rooms === roomsFilter.value);
  }

  // Район
  if (districtFilter.value !== 'all') {
    result = result.filter((item) => item.district === districtFilter.value);
  }

  return result;
});

// ---------- Избранное: переключение ----------
function isFavorite(id: string): boolean {
  return favorites.value.some((f) => f.id === id);
}

function toggleFavorite(listing: Listing) {
  const idx = favorites.value.findIndex((f) => f.id === listing.id);
  if (idx >= 0) {
    favorites.value.splice(idx, 1);
  } else {
    favorites.value.push(listing);
  }
}

// ---------- Сброс фильтров ----------
function resetFilters() {
  searchQuery.value = '';
  minPrice.value = null;
  maxPrice.value = null;
  roomsFilter.value = 'all';
  districtFilter.value = 'all';
  showFavoritesOnly.value = false;
}

// ---------- Форматирование ----------
function formatPrice(price: number | null): string {
  if (price === null || price === undefined) return 'Цена не указана';
  return new Intl.NumberFormat('ru-RU').format(price) + ' ₽';
}

function formatRooms(rooms: number | null): string {
  if (rooms === null || rooms === undefined) return '—';
  return rooms === 0 ? 'Студия' : `${rooms} комн.`;
}

function formatArea(area: number | null): string {
  if (area === null || area === undefined) return '—';
  return `${area} м²`;
}

function photoOrPlaceholder(photos: string[]): string {
  return photos.length > 0
    ? photos[0]
    : 'https://placehold.co/400x300?text=Нет+фото';
}
</script>

<template>
  <div class="app">
    <h1>Аренда жилья</h1>

    <!-- Поиск и фильтры -->
    <section class="filters">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="Поиск по названию..."
        class="filter-input"
      />

      <div class="filter-row">
        <label>
          Цена от:
          <input v-model.number="minPrice" type="number" min="0" />
        </label>
        <label>
          Цена до:
          <input v-model.number="maxPrice" type="number" min="0" />
        </label>

        <label>
          Комнаты:
          <select v-model="roomsFilter">
            <option value="all">Все</option>
            <option :value="0">Студия</option>
            <option :value="1">1</option>
            <option :value="2">2</option>
            <option :value="3">3</option>
            <option :value="4">4+</option>
          </select>
        </label>

        <label>
          Район:
          <select v-model="districtFilter">
            <option value="all">Все</option>
            <option v-for="d in allDistricts" :key="d" :value="d">
              {{ d }}
            </option>
          </select>
        </label>

        <label class="checkbox">
          <input v-model="showFavoritesOnly" type="checkbox" />
          Только избранное
        </label>

        <button @click="resetFilters">Сбросить</button>
      </div>
    </section>

    <!-- Статус загрузки / ошибка -->
    <p v-if="loading">Загрузка объявлений...</p>
    <p v-else-if="error" class="error">{{ error }}</p>

    <!-- Счётчик найденных -->
    <p v-else class="counter">
      Найдено объявлений: <strong>{{ filteredListings.length }}</strong>
    </p>

    <!-- Сообщение, если ничего не найдено -->
    <div
      v-if="!loading && !error && filteredListings.length === 0"
      class="empty"
    >
      <p>По выбранным условиям объявления не найдены.</p>
      <p>Попробуйте изменить фильтры или <button @click="resetFilters">сбросить их</button>.</p>
    </div>

    <!-- Сетка карточек -->
    <section v-else class="grid">
      <article
        v-for="item in filteredListings"
        :key="item.id"
        class="card"
        @click="selectedListing = item"
      >
        <div class="photo-wrap">
          <img
            :src="photoOrPlaceholder(item.photos)"
            :alt="item.title"
            loading="lazy"
            @error="($event.target as HTMLImageElement).src = 'https://placehold.co/400x300?text=Нет+фото'"
          />
          <button
            class="fav-btn"
            :class="{ active: isFavorite(item.id) }"
            :title="isFavorite(item.id) ? 'Убрать из избранного' : 'В избранное'"
            @click.stop="toggleFavorite(item)"
          >
            {{ isFavorite(item.id) ? '★' : '☆' }}
          </button>
        </div>

        <div class="card-body">
          <h3 class="card-title">{{ item.title }}</h3>
          <p class="card-price">{{ formatPrice(item.price) }}</p>
          <p class="card-meta">
            <span>{{ formatRooms(item.rooms) }}</span>
            <span>{{ formatArea(item.area) }}</span>
            <span v-if="item.district">{{ item.district }}</span>
          </p>
        </div>
      </article>
    </section>

    <!-- Модальное окно с подробностями -->
    <div
      v-if="selectedListing"
      class="modal-backdrop"
      @click.self="selectedListing = null"
    >
      <div class="modal">
        <button class="modal-close" @click="selectedListing = null">×</button>

        <div class="modal-photos">
          <img
            v-for="(photo, idx) in selectedListing.photos.length
              ? selectedListing.photos
              : ['https://placehold.co/600x400?text=Нет+фото']"
            :key="idx"
            :src="photo"
            :alt="selectedListing.title"
            @error="($event.target as HTMLImageElement).src = 'https://placehold.co/600x400?text=Нет+фото'"
          />
        </div>

        <h2>{{ selectedListing.title }}</h2>

        <p class="modal-price">{{ formatPrice(selectedListing.price) }}</p>

        <ul class="modal-meta">
          <li>Комнаты: {{ formatRooms(selectedListing.rooms) }}</li>
          <li>Площадь: {{ formatArea(selectedListing.area) }}</li>
          <li v-if="selectedListing.district">
            Район: {{ selectedListing.district }}
          </li>
        </ul>

        <p v-if="selectedListing.description" class="modal-desc">
          {{ selectedListing.description }}
        </p>
        <p v-else class="modal-desc muted">Описание отсутствует.</p>

        <div class="modal-actions">
          <button
            class="fav-btn-large"
            :class="{ active: isFavorite(selectedListing.id) }"
            @click="toggleFavorite(selectedListing)"
          >
            {{ isFavorite(selectedListing.id) ? 'Убрать из избранного' : 'В избранное' }}
          </button>

          <a
            v-if="selectedListing.url"
            :href="selectedListing.url"
            target="_blank"
            rel="noopener"
            class="source-link"
          >
            Открыть на Домклике
          </a>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.app {
  max-width: 1200px;
  margin: 0 auto;
  padding: 1rem;
  font-family: system-ui, sans-serif;
}

.filters {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1rem;
  padding: 1rem;
  background: #f5f5f5;
  border-radius: 8px;
}

.filter-input {
  padding: 0.5rem;
  font-size: 1rem;
  border: 1px solid #ccc;
  border-radius: 6px;
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 1.25rem;
  align-items: center;
}

.filter-row label {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.9rem;
}

.filter-row input[type='number'] {
  width: 100px;
  padding: 0.3rem 0.4rem;
}

.filter-row select {
  padding: 0.3rem 0.4rem;
}

.checkbox {
  cursor: pointer;
}

button {
  cursor: pointer;
  padding: 0.4rem 0.8rem;
  border: 1px solid #ccc;
  border-radius: 6px;
  background: #fff;
}

.counter {
  font-size: 1rem;
  margin: 0.5rem 0 1rem;
}

.error {
  color: #c00;
}

.empty {
  text-align: center;
  padding: 3rem 1rem;
  color: #666;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 1rem;
}

.card {
  border: 1px solid #e0e0e0;
  border-radius: 10px;
  overflow: hidden;
  cursor: pointer;
  transition: box-shadow 0.15s;
  background: #fff;
}

.card:hover {
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.1);
}

.photo-wrap {
  position: relative;
  height: 180px;
  background: #eee;
}

.photo-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.fav-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 34px;
  height: 34px;
  padding: 0;
  font-size: 1.2rem;
  border-radius: 50%;
  border: none;
  background: rgba(255, 255, 255, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
}

.fav-btn.active {
  color: #f5a623;
}

.card-body {
  padding: 0.75rem;
}

.card-title {
  margin: 0 0 0.4rem;
  font-size: 1rem;
  line-height: 1.3;
}

.card-price {
  margin: 0 0 0.4rem;
  font-weight: 700;
  color: #1a6d1a;
}

.card-meta {
  margin: 0;
  display: flex;
  gap: 0.75rem;
  font-size: 0.85rem;
  color: #666;
}

/* ---------- Модальное окно ---------- */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 50;
}

.modal {
  position: relative;
  background: #fff;
  border-radius: 12px;
  max-width: 760px;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  padding: 1.25rem;
}

.modal-close {
  position: absolute;
  top: 0.5rem;
  right: 0.75rem;
  border: none;
  background: none;
  font-size: 1.6rem;
  line-height: 1;
}

.modal-photos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.modal-photos img {
  width: 100%;
  height: 110px;
  object-fit: cover;
  border-radius: 8px;
}

.modal h2 {
  margin: 0 0 0.5rem;
  font-size: 1.25rem;
}

.modal-price {
  font-size: 1.2rem;
  font-weight: 700;
  color: #1a6d1a;
  margin: 0 0 0.75rem;
}

.modal-meta {
  padding-left: 1.2rem;
  margin: 0 0 0.75rem;
  color: #444;
}

.modal-desc {
  white-space: pre-line;
  line-height: 1.5;
}

.muted {
  color: #888;
}

.modal-actions {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  flex-wrap: wrap;
  margin-top: 1rem;
}

.fav-btn-large {
  padding: 0.55rem 1rem;
  font-size: 0.95rem;
}

.fav-btn-large.active {
  color: #f5a623;
  border-color: #f5a623;
}

.source-link {
  padding: 0.55rem 1rem;
  border: 1px solid #ccc;
  border-radius: 6px;
  text-decoration: none;
  color: inherit;
}
</style>