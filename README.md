# ZapFriend — Sistema de Pagamentos

Site de pagamentos com integração ao **Mercado Pago Checkout Pro**.

## 📁 Estrutura

```
zapfriend/
├── server.js          ← Backend Node.js + Express + Mercado Pago
├── package.json
├── .env               ← Suas credenciais (criar a partir do .env.example)
├── .env.example       ← Modelo de variáveis de ambiente
└── public/
    ├── index.html     ← Página principal (planos + checkout)
    ├── success.html   ← Pagamento aprovado
    ├── failure.html   ← Pagamento rejeitado
    └── pending.html   ← Pagamento pendente (boleto/pix)
```

## ⚙️ Configuração

### 1. Instalar dependências
```bash
npm install
```

### 2. Configurar credenciais do Mercado Pago
1. Acesse: https://www.mercadopago.com.br/developers/panel
2. Vá em **Suas integrações** → crie um app ou use um existente
3. Copie as credenciais de **Teste** (para desenvolvimento) ou **Produção**

Crie o arquivo `.env` (copie de `.env.example`):
```bash
cp .env.example .env
```

Edite o `.env`:
```env
MP_ACCESS_TOKEN=TEST-xxxx-xxxx-xxxx    # Seu Access Token
MP_PUBLIC_KEY=TEST-xxxx-xxxx-xxxx      # Sua Public Key
BASE_URL=http://localhost:3000         # URL do servidor
PORT=3000
```

### 3. Rodar o servidor
```bash
# Modo desenvolvimento (auto-reload)
npm run dev

# ou modo produção
npm start
```

Acesse: **http://localhost:3000**

## 💳 Fluxo de Pagamento

1. Usuário escolhe um plano na página principal
2. Preenche nome e e-mail no modal
3. Backend cria uma **Preferência** no Mercado Pago
4. Usuário é redirecionado para o **Checkout Pro** do Mercado Pago
5. Após o pagamento, é redirecionado para `/success`, `/failure` ou `/pending`
6. Mercado Pago envia notificação para o **webhook** `/webhook`

## 🔗 Endpoints da API

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/plans` | Lista planos disponíveis |
| POST | `/api/create-preference` | Cria preferência de pagamento |
| GET | `/api/payment/:id` | Consulta status de um pagamento |
| GET | `/api/config` | Retorna Public Key para o frontend |
| POST | `/webhook` | Recebe notificações do Mercado Pago |

## 🌐 Webhook (produção)

Para receber notificações em produção, expor o servidor com:
- **ngrok** (desenvolvimento): `ngrok http 3000`
- **Deploy**: Render, Railway, Heroku, VPS, etc.

Depois configure o `BASE_URL` no `.env` com a URL pública.

## 📋 Planos Configurados

Edite os planos diretamente em `server.js` na constante `PLANS`.

| Plano | Preço Mensal |
|-------|-------------|
| Básico | R$ 29,90 |
| Pro | R$ 79,90 |
| Enterprise | R$ 199,90 |

## 🛡️ Credenciais de Teste

Use os [cartões de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/additional-content/your-integrations/test/cards) do Mercado Pago:

| Resultado | Número do Cartão |
|-----------|-----------------|
| Aprovado | 5031 4332 1540 6351 |
| Recusado | 4000 0000 0000 0002 |

CVV: qualquer 3 dígitos · Data: qualquer data futura
