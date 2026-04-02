const portfolioItems = Array.from(document.querySelectorAll('.portfolio-item'));
const portfolioPlayer = document.getElementById('portfolio-player');
const portfolioTitle = document.getElementById('portfolio-title');
const portfolioKicker = document.getElementById('portfolio-kicker');
const portfolioDescription = document.getElementById('portfolio-description');
const portfolioIndex = document.getElementById('portfolio-index');
const portfolioNext = document.getElementById('portfolio-next');
const reviewForm = document.getElementById('review-form');
const starButtons = Array.from(document.querySelectorAll('.star-btn'));
const starInput = document.getElementById('review-stars');
const reviewSort = document.getElementById('review-sort');
const reviewTabs = Array.from(document.querySelectorAll('.review-tab'));
const reviewsGrid = document.getElementById('reviews-grid');
const reviewCount = document.getElementById('review-count');
const reviewAverage = document.getElementById('review-average');
const reviewLastDate = document.getElementById('review-last-date');
const reviewFormNote = document.getElementById('review-form-note');

const SUPABASE_CONFIG = window.AUTOBEN_SUPABASE_CONFIG || {};
const SUPABASE_BUCKET = SUPABASE_CONFIG.bucket || 'review-media';
const REVIEW_TABLE = SUPABASE_CONFIG.table || 'reviews';

let activePortfolioIndex = 0;
let activeReviewTab = 'todas';
let reviews = [];
let supabaseClient = null;

function formatSlideIndex(index) {
    return String(index + 1).padStart(2, '0');
}

function syncPortfolioItem(index) {
    const safeIndex = (index + portfolioItems.length) % portfolioItems.length;
    const activeItem = portfolioItems[safeIndex];

    if (!activeItem || !portfolioPlayer) {
        return;
    }

    activePortfolioIndex = safeIndex;

    portfolioItems.forEach((item, itemIndex) => {
        const isActive = itemIndex === safeIndex;
        item.classList.toggle('is-active', isActive);
        item.setAttribute('aria-pressed', String(isActive));
    });

    portfolioPlayer.src = activeItem.dataset.video || '';
    portfolioPlayer.load();

    if (portfolioTitle) {
        portfolioTitle.textContent = activeItem.dataset.title || '';
    }

    if (portfolioKicker) {
        portfolioKicker.textContent = activeItem.dataset.kicker || '';
    }

    if (portfolioDescription) {
        portfolioDescription.textContent = activeItem.dataset.description || '';
    }

    if (portfolioIndex) {
        portfolioIndex.textContent = formatSlideIndex(safeIndex);
    }

    const playPromise = portfolioPlayer.play();

    if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
            portfolioPlayer.controls = true;
        });
    }
}

if (portfolioItems.length && portfolioPlayer) {
    portfolioItems.forEach((item, index) => {
        item.addEventListener('click', () => {
            syncPortfolioItem(index);
        });
    });

    if (portfolioNext) {
        portfolioNext.addEventListener('click', () => {
            syncPortfolioItem(activePortfolioIndex + 1);
        });
    }

    portfolioPlayer.addEventListener('ended', () => {
        syncPortfolioItem(activePortfolioIndex + 1);
    });

    syncPortfolioItem(0);
}

function setStars(value) {
    if (!starInput) {
        return;
    }

    const rating = Math.max(1, Math.min(5, Number(value) || 5));
    starInput.value = String(rating);

    starButtons.forEach((button) => {
        const isActive = Number(button.dataset.value) <= rating;
        button.classList.toggle('is-active', isActive);
    });
}

function escapeHtml(text) {
    return String(text ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function formatReviewDate(timestamp) {
    if (!timestamp) {
        return '-';
    }

    return new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short'
    }).format(new Date(timestamp));
}

function starsMarkup(total) {
    const safeTotal = Math.max(1, Math.min(5, Number(total) || 5));
    return `<div class="review-stars" aria-label="${safeTotal} estrelas">${'★'.repeat(safeTotal)}${'☆'.repeat(5 - safeTotal)}</div>`;
}

function isSupabaseReady() {
    return Boolean(
        SUPABASE_CONFIG.url
        && SUPABASE_CONFIG.anonKey
        && window.supabase
        && typeof window.supabase.createClient === 'function'
    );
}

function getSupabaseClient() {
    if (!isSupabaseReady()) {
        return null;
    }

    if (!supabaseClient) {
        supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
    }

    return supabaseClient;
}

function setReviewBackendStatus(message, isError = false) {
    if (!reviewFormNote) {
        return;
    }

    reviewFormNote.textContent = message;
    reviewFormNote.style.color = isError ? '#ffb3a0' : '';
}

async function getAllReviews() {
    const client = getSupabaseClient();

    if (!client) {
        throw new Error('Supabase nao configurado');
    }

    const { data, error } = await client
        .from(REVIEW_TABLE)
        .select('id, name, city, text, stars, media_type, media_url, created_at')
        .order('created_at', { ascending: false });

    if (error) {
        throw error;
    }

    return Array.isArray(data)
        ? data.map((review) => ({
            id: review.id,
            name: review.name,
            city: review.city || '',
            text: review.text,
            stars: review.stars,
            mediaType: review.media_type || null,
            mediaUrl: review.media_url || '',
            createdAt: review.created_at ? new Date(review.created_at).getTime() : Date.now()
        }))
        : [];
}

async function uploadReviewMedia(file, mediaType) {
    if (!file || !mediaType) {
        return { mediaPath: null, mediaUrl: null };
    }

    const client = getSupabaseClient();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
    const filePath = `${mediaType}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await client.storage
        .from(SUPABASE_BUCKET)
        .upload(filePath, file, { upsert: false });

    if (uploadError) {
        throw uploadError;
    }

    const { data } = client.storage.from(SUPABASE_BUCKET).getPublicUrl(filePath);

    return {
        mediaPath: filePath,
        mediaUrl: data && data.publicUrl ? data.publicUrl : null
    };
}

async function addReview(review) {
    const client = getSupabaseClient();
    const mediaUpload = await uploadReviewMedia(review.mediaFile, review.mediaType);
    const payload = {
        name: review.name,
        city: review.city,
        text: review.text,
        stars: review.stars,
        media_type: review.mediaType,
        media_path: mediaUpload.mediaPath,
        media_url: mediaUpload.mediaUrl,
        created_at: new Date(review.createdAt).toISOString()
    };

    const { data, error } = await client
        .from(REVIEW_TABLE)
        .insert(payload)
        .select('id, name, city, text, stars, media_type, media_url, created_at')
        .single();

    if (error) {
        throw error;
    }

    return {
        id: data.id,
        name: data.name,
        city: data.city || '',
        text: data.text,
        stars: data.stars,
        mediaType: data.media_type || null,
        mediaUrl: data.media_url || '',
        createdAt: data.created_at ? new Date(data.created_at).getTime() : review.createdAt
    };
}

function updateReviewSummary() {
    if (!reviewCount || !reviewAverage || !reviewLastDate) {
        return;
    }

    const total = reviews.length;
    const average = total
        ? reviews.reduce((sum, review) => sum + Number(review.stars || 0), 0) / total
        : 0;
    const newestDate = total
        ? Math.max(...reviews.map((review) => Number(review.createdAt) || 0))
        : 0;

    reviewCount.textContent = String(total);
    reviewAverage.textContent = average.toFixed(1).replace('.', ',');
    reviewLastDate.textContent = newestDate ? formatReviewDate(newestDate) : '-';
}

function filteredReviews() {
    const selectedSort = reviewSort ? reviewSort.value : 'recentes';
    let result = [...reviews];

    if (activeReviewTab === 'comentarios') {
        result = result.filter((review) => !review.mediaType);
    }

    if (activeReviewTab === 'fotos') {
        result = result.filter((review) => review.mediaType === 'image');
    }

    if (activeReviewTab === 'videos') {
        result = result.filter((review) => review.mediaType === 'video');
    }

    if (selectedSort === 'melhores') {
        result.sort((first, second) => {
            const starDiff = Number(second.stars || 0) - Number(first.stars || 0);
            if (starDiff !== 0) {
                return starDiff;
            }

            return Number(second.createdAt || 0) - Number(first.createdAt || 0);
        });

        return result;
    }

    return result.sort((first, second) => Number(second.createdAt || 0) - Number(first.createdAt || 0));
}

function reviewMediaMarkup(review) {
    if (!review.mediaUrl || !review.mediaType) {
        return '';
    }
    if (review.mediaType === 'image') {
        return `<img src="${review.mediaUrl}" alt="Foto enviada na avaliacao">`;
    }

    return `<video controls src="${review.mediaUrl}"></video>`;
}

function reviewCardMarkup(review) {
    const city = review.city ? `<span class="review-card-city">${escapeHtml(review.city)}</span>` : '';
    const chip = review.mediaType === 'image'
        ? '<span class="review-chip">Foto enviada</span>'
        : review.mediaType === 'video'
            ? '<span class="review-chip">Vídeo enviado</span>'
            : '<span class="review-chip">Comentário arquivado</span>';

    return `
        <article class="review-card">
            <div class="review-card-header">
                <div>
                    <strong>${escapeHtml(review.name)}</strong>
                    ${city}
                </div>
                <span class="review-card-date">${formatReviewDate(review.createdAt)}</span>
            </div>
            ${starsMarkup(review.stars)}
            ${chip}
            <p>${escapeHtml(review.text)}</p>
            ${reviewMediaMarkup(review)}
        </article>
    `;
}

function setActiveReviewTab(tabName) {
    activeReviewTab = tabName;

    reviewTabs.forEach((tab) => {
        const isActive = tab.dataset.tab === tabName;
        tab.classList.toggle('is-active', isActive);
        tab.setAttribute('aria-selected', String(isActive));
    });

    renderReviews();
}

function renderReviews() {
    if (!reviewsGrid) {
        return;
    }

    const visibleReviews = filteredReviews();
    const emptyMessage = '<p class="review-empty">Nenhuma avaliação arquivada neste filtro ainda.</p>';

    reviewsGrid.innerHTML = visibleReviews.length
        ? visibleReviews.map(reviewCardMarkup).join('')
        : emptyMessage;

    updateReviewSummary();
}

async function loadReviews() {
    if (!reviewsGrid) {
        return;
    }

    if (!isSupabaseReady()) {
        reviews = [];
        renderReviews();
        setReviewBackendStatus('Preencha url e anonKey em backend-config.js para arquivar avaliações online.', true);
        return;
    }

    try {
        reviews = await getAllReviews();
        setReviewBackendStatus('Avaliações conectadas ao arquivo online.');
    } catch (error) {
        console.warn('Nao foi possivel carregar as avaliacoes.', error);
        reviews = [];
        setReviewBackendStatus('Nao foi possivel carregar as avaliações online. Verifique a configuração do backend.', true);
    }

    renderReviews();
}

starButtons.forEach((button) => {
    button.addEventListener('click', () => {
        setStars(button.dataset.value);
    });
});

reviewTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
        setActiveReviewTab(tab.dataset.tab || 'todas');
    });
});

if (reviewSort) {
    reviewSort.addEventListener('change', renderReviews);
}

if (reviewForm) {
    reviewForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        if (!isSupabaseReady()) {
            setReviewBackendStatus('Configure backend-config.js antes de publicar avaliações online.', true);
            return;
        }

        const nameInput = document.getElementById('review-name');
        const cityInput = document.getElementById('review-city');
        const textInput = document.getElementById('review-text');
        const mediaInput = document.getElementById('review-media');
        const mediaFile = mediaInput && mediaInput.files ? mediaInput.files[0] : null;
        const mediaType = mediaFile
            ? mediaFile.type.startsWith('video/')
                ? 'video'
                : mediaFile.type.startsWith('image/')
                    ? 'image'
                    : null
            : null;

        const review = {
            name: nameInput.value.trim(),
            city: cityInput.value.trim(),
            text: textInput.value.trim(),
            stars: Number(starInput ? starInput.value : 5),
            createdAt: Date.now(),
            mediaType,
            mediaFile: mediaType ? mediaFile : null
        };

        if (!review.name || !review.text) {
            return;
        }

        try {
            const savedReview = await addReview(review);
            reviews.push(savedReview);
            reviewForm.reset();
            setStars(5);
            setReviewBackendStatus('Avaliação publicada e arquivada online com sucesso.');
            setActiveReviewTab('todas');
        } catch (error) {
            console.warn('Nao foi possivel salvar a avaliacao.', error);
            setReviewBackendStatus('Nao foi possivel publicar a avaliação. Verifique bucket, tabela e permissões do backend.', true);
        }
    });
}

setStars(5);
loadReviews();
