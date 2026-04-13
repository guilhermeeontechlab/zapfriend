import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Detecta URL base: Vercel > .env > localhost
const BASE_URL =
  process.env.BASE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ||
  `http://localhost:${PORT}`;

// ── Credenciais Cakto ──
const CAKTO_CLIENT_ID     = process.env.CAKTO_CLIENT_ID;
const CAKTO_CLIENT_SECRET = process.env.CAKTO_CLIENT_SECRET;
const CAKTO_API_BASE      = 'https://api.cakto.com.br/public_api';

// ── Slug da oferta Cakto (configure no painel → Produtos → ZapFriend → Ofertas) ──
// Exemplo: se o link for https://pay.cakto.com.br/meu-produto, o slug é "meu-produto"
const CAKTO_OFFER_SLUG = process.env.CAKTO_OFFER_SLUG || null;

// ── Middleware ──
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(join(__dirname, 'public')));

// ─────────────────────────────────────────────
// CAKTO AUTH — obtém access_token via OAuth2
// ─────────────────────────────────────────────
let cachedToken = null;
let tokenExpiry = 0;

async function getCaktoToken() {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken;

  const body = new URLSearchParams({
    client_id:     CAKTO_CLIENT_ID,
    client_secret: CAKTO_CLIENT_SECRET,
  });

  const res = await fetch(`${CAKTO_API_BASE}/token/`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    body.toString(),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Cakto Auth falhou: ${res.status} — ${err}`);
  }

  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiry = Date.now() + (data.expires_in - 300) * 1000;
  console.log('🔑 Token Cakto obtido com sucesso');
  return cachedToken;
}

// ─────────────────────────────────────────────
// Helper: requisição autenticada à API Cakto
// ─────────────────────────────────────────────
async function caktoRequest(path, options = {}) {
  const token = await getCaktoToken();
  const url = `${CAKTO_API_BASE}${path}`;

  const res = await fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }

  if (!res.ok) throw new Error(`Cakto API ${path}: ${res.status} — ${JSON.stringify(data)}`);
  return data;
}

// ─────────────────────────────────────────────
// Produto fixo: ZapFriend — R$ 5,00
//
// FLUXO CORRETO:
//   1. Crie o produto e a oferta no painel Cakto
//      (app.cakto.com.br → Produtos → ZapFriend → Ofertas)
//   2. Copie o slug da oferta (ex: "zapfriend-acesso")
//   3. Adicione ao .env:  CAKTO_OFFER_SLUG=zapfriend-acesso
//
// O slug da oferta via API (fallback) é usado apenas se
// CAKTO_OFFER_SLUG não estiver definido.
// ─────────────────────────────────────────────
const PRODUCT_NAME  = 'ZapFriend';
const PRODUCT_PRICE = 500; // centavos → R$ 5,00

let _resolvedSlug = CAKTO_OFFER_SLUG || null;

async function resolveOfferSlug() {
  // 1. Prioridade: variável de ambiente definida manualmente
  if (_resolvedSlug) return _resolvedSlug;

  // 2. Fallback: busca via API (produto deve estar ativo no painel)
  console.log('🔍 CAKTO_OFFER_SLUG não definido — buscando via API...');
  const products = await caktoRequest('/products/');
  const list = products.results || products;
  const product = list.find(p => p.name === PRODUCT_NAME);

  if (!product) {
    throw new Error(
      `Produto "${PRODUCT_NAME}" não encontrado na Cakto. ` +
      'Crie o produto no painel e defina CAKTO_OFFER_SLUG no .env'
    );
  }

  console.log('🔍 Produto encontrado:', JSON.stringify(product, null, 2));

  // Tenta extrair o slug de checkout do objeto do produto
  const slug =
    product.slug ||
    product.checkout_slug ||
    product.payment_link ||
    product.checkout_url;

  if (!slug) {
    throw new Error(
      `Produto "${PRODUCT_NAME}" encontrado (id: ${product.id}) mas sem slug de checkout.\n` +
      'Defina CAKTO_OFFER_SLUG no .env com o slug do link de pagamento.\n' +
      `Campos disponíveis: ${JSON.stringify(Object.keys(product))}`
    );
  }

  // Normaliza: extrai só o slug se vier como URL completa
  const normalized = slug.replace(/^https?:\/\/pay\.cakto\.com\.br\//, '');
  _resolvedSlug = normalized;
  console.log(`🏷️  Slug de oferta resolvido: ${_resolvedSlug}`);
  return _resolvedSlug;
}

// ─────────────────────────────────────────────
// ROTAS
// ─────────────────────────────────────────────

// Informações do produto/preço
app.get('/api/product', (req, res) => {
  res.json({
    name:        PRODUCT_NAME,
    price:       PRODUCT_PRICE / 100,
    description: 'Acesso completo ao ZapFriend',
    features: [
      'Automação WhatsApp ilimitada',
      'Respostas automáticas com IA',
      'Integração com CRM',
      'Relatórios em tempo real',
      'Suporte via WhatsApp',
    ],
  });
});

// Gera link de checkout Cakto
app.post('/api/create-checkout', async (req, res) => {
  const { name, email } = req.body;

  if (!name || !email) {
    return res.status(400).json({ error: 'Nome e e-mail são obrigatórios' });
  }

  try {
    const offerSlug = await resolveOfferSlug();

    // Link de checkout com dados pré-preenchidos
    const checkoutUrl =
      `https://pay.cakto.com.br/${offerSlug}` +
      `?name=${encodeURIComponent(name)}&email=${encodeURIComponent(email)}`;

    console.log(`💳 Checkout gerado para ${email}: ${checkoutUrl}`);
    res.json({ checkoutUrl, offerSlug });

  } catch (err) {
    console.error('Erro ao gerar checkout:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Webhook recebe notificações Cakto
app.post('/webhook', async (req, res) => {
  const payload = req.body;
  console.log('\n📩 Webhook Cakto recebido:', JSON.stringify(payload, null, 2));

  const event = payload.event || payload.type;
  const data  = payload.data  || payload;

  switch (event) {
    case 'purchase_approved':
    case 'purchase.approved':
      console.log('✅ COMPRA APROVADA!', {
        comprador: data.customer?.email || data.buyer?.email,
        valor:     data.amount || data.total,
        pedido:    data.id || data.order_id,
      });
      // TODO: liberar acesso, enviar email, salvar no banco...
      break;

    case 'purchase_refused':
    case 'purchase.refused':
      console.log('❌ Compra recusada');
      break;

    case 'purchase_refunded':
    case 'purchase.refunded':
      console.log('↩️  Reembolso solicitado');
      break;

    case 'checkout_abandoned':
      console.log('🛒 Checkout abandonado');
      break;

    default:
      console.log(`ℹ️  Evento desconhecido: ${event}`);
  }

  res.status(200).json({ received: true });
});

// Páginas de retorno
app.get('/success', (req, res) => res.sendFile(join(__dirname, 'public', 'success.html')));
app.get('/failure', (req, res) => res.sendFile(join(__dirname, 'public', 'failure.html')));
app.get('/pending',  (req, res) => res.sendFile(join(__dirname, 'public', 'pending.html')));

// ─────────────────────────────────────────────
// START
// ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 ZapFriend Pagamentos → ${BASE_URL}`);
  console.log(`🔑 Cakto Client ID: ${CAKTO_CLIENT_ID ? '✅ OK' : '❌ NÃO CONFIGURADO'}`);
  console.log(`🏷️  Offer slug: ${CAKTO_OFFER_SLUG ? `✅ ${CAKTO_OFFER_SLUG}` : '⚠️  NÃO DEFINIDO (usar API fallback)'}`);
  console.log(`🌐 BASE_URL: ${BASE_URL}\n`);
});
