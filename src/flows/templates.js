/*
 * The ready flows (models) of the web: Sales, Support, FAQ with AI, Out of hours, Forward photos and Mirror VIPs, in the
 * language of the bot (zapbot.lang). A new flow from a model starts off: you adjust and test it before turning it on.
 */

const { getSetting } = require('../settings');

const TEXTS = {
    en_US: {
        sales: ['🛒 Sales', 'A menu of products, the questions of a quote (name, email), the lead saved, and a seller with the conversation mirrored.'],
        support: ['🛠️ Support', 'The problem area, the order number checked, a rating at the end and a human when it is not solved.'],
        faq: ['❓ FAQ with AI', 'The most common questions answered by ChatGPT from your FAQ, a human with #.'],
        afterHours: ['🌙 Out of hours', 'Out of the business hours: says when you answer and saves who wrote, to get back.'],
        forward: ['↪️ Forward photos', 'A rule: every photo a chosen contact sends is copied to a group.'],
        mirror: ['👁️ Mirror VIPs', 'A rule: the conversation of the contacts tagged vip is copied to you, to follow.'],
        hi: ['hi', 'hello', 'good morning', 'good afternoon', 'good evening', 'menu'],
        names: { welcome: 'Welcome', menu: 'Menu', catalog: 'Catalog', name: 'Name', email: 'Email', lead: 'Lead', thanks: 'Thanks', seller: 'Seller', area: 'Area', order: 'Order', status: 'Status', solved: 'Solved?', rating: 'Rating', bye: 'Bye', human: 'Agent', ai: 'AI', closed: 'Closed', getback: 'Get back', end: 'End', copy: 'Copy', mirror: 'Mirror' },
        n: {
            welcome: 'Hi {first_name}! 👋 Welcome to our service.',
            menu: 'How can we help?',
            buy: 'I want to buy', quote: 'A quote', seller: 'Talk to a seller',
            catalog: 'Here is our catalog 👇 (attach the PDF or the photos here in the web)',
            askName: 'What is your name?', askEmail: 'And your email, for the quote?',
            thanks: 'Thank you, {var.name}! A seller will send the quote to {var.email} soon. ✅',
            sellerText: '👤 A seller will talk to you here in a moment.',
            area: 'What is it about?', orders: 'My order', product: 'A product with a problem', other: 'Something else',
            askOrder: 'What is the number of the order? (only the digits)', orderOk: 'Order {var.order} found: it is on the way! 🚚',
            solved: 'Did that solve it?', yes: 'Yes', no: 'No, I need a human',
            rating: 'From 1 to 5, how was the service?', bye: 'Thank you! 💚',
            aiIntro: 'Ask me anything about our products, prices and delivery. Type # to talk to an agent.',
            aiPrompt: 'You are the service of a small online store. Be short and friendly.',
            faq: 'Delivery: 3 to 7 business days, free above $100.\nPayment: card, bank slip or instant transfer.\nReturns: up to 7 days after the delivery.',
            closed: '🌙 We are closed now: we answer Monday to Friday, 9 am to 6 pm. Leave your message and we get back to you first thing! ✅',
            later: 'Get back to {name} (+{number}) who wrote out of hours'
        }
    },
    pt_BR: {
        sales: ['🛒 Vendas', 'Um menu de produtos, as perguntas de um orçamento (nome, e-mail), o lead salvo e um vendedor com a conversa espelhada.'],
        support: ['🛠️ Suporte', 'O assunto, o número do pedido conferido, uma nota no fim e um humano quando não resolve.'],
        faq: ['❓ FAQ com IA', 'As perguntas mais comuns respondidas pelo ChatGPT a partir do seu FAQ, um humano com #.'],
        afterHours: ['🌙 Fora do expediente', 'Fora do horário comercial: diz quando vocês respondem e salva quem escreveu, para retornar.'],
        forward: ['↪️ Encaminhar fotos', 'Uma regra: toda foto que um contato escolhido manda é copiada para um grupo.'],
        mirror: ['👁️ Espelhar VIPs', 'Uma regra: a conversa dos contatos com a etiqueta vip é copiada para você, para acompanhar.'],
        hi: ['oi', 'olá', 'ola', 'bom dia', 'boa tarde', 'boa noite', 'menu'],
        names: { welcome: 'Boas-vindas', menu: 'Menu', catalog: 'Catálogo', name: 'Nome', email: 'E-mail', lead: 'Lead', thanks: 'Obrigado', seller: 'Vendedor', area: 'Assunto', order: 'Pedido', status: 'Situação', solved: 'Resolveu?', rating: 'Nota', bye: 'Tchau', human: 'Atendente', ai: 'IA', closed: 'Fechado', getback: 'Retornar', end: 'Fim', copy: 'Cópia', mirror: 'Espelho' },
        n: {
            welcome: 'Olá {first_name}! 👋 Bem-vindo ao nosso atendimento.',
            menu: 'Como podemos ajudar?',
            buy: 'Quero comprar', quote: 'Um orçamento', seller: 'Falar com um vendedor',
            catalog: 'Aqui está o nosso catálogo 👇 (anexe o PDF ou as fotos aqui na web)',
            askName: 'Qual é o seu nome?', askEmail: 'E o seu e-mail, para o orçamento?',
            thanks: 'Obrigado, {var.name}! Um vendedor manda o orçamento para {var.email} em breve. ✅',
            sellerText: '👤 Um vendedor vai falar com você aqui em instantes.',
            area: 'Sobre o que é?', orders: 'Meu pedido', product: 'Um produto com defeito', other: 'Outro assunto',
            askOrder: 'Qual é o número do pedido? (só os números)', orderOk: 'Pedido {var.order} encontrado: está a caminho! 🚚',
            solved: 'Isso resolveu?', yes: 'Sim', no: 'Não, preciso de um humano',
            rating: 'De 1 a 5, como foi o atendimento?', bye: 'Obrigado! 💚',
            aiIntro: 'Pergunte o que quiser sobre os nossos produtos, preços e entrega. Digite # para falar com um atendente.',
            aiPrompt: 'Você é o atendimento de uma pequena loja online. Seja curto e simpático.',
            faq: 'Entrega: 3 a 7 dias úteis, frete grátis acima de R$ 100.\nPagamento: cartão, boleto ou Pix.\nTrocas: até 7 dias depois da entrega.',
            closed: '🌙 Estamos fechados agora: atendemos de segunda a sexta, das 9h às 18h. Deixe a sua mensagem que retornamos logo cedo! ✅',
            later: 'Retornar para {name} (+{number}), que escreveu fora do expediente'
        }
    }
};

const pos = (i, j = 0) => ({ x: 40 + j * 260, y: 40 + i * 150 });

function build(lang) {
    const T = TEXTS[lang] ?? TEXTS.en_US;
    const n = T.n;
    const nm = T.names;
    const trigger = (extra = {}) => ({ keywords: T.hi, first: true, where: 'private', from: 'any', hours: 'always', ...extra });
    return [
        {
            key: 'sales', name: T.sales[0], description: T.sales[1],
            definition: {
                mode: 'conversation', start: 'welcome', trigger: trigger(),
                nodes: [
                    { id: 'welcome', kind: 'message', name: nm.welcome, text: n.welcome, next: 'menu', pos: pos(0) },
                    { id: 'menu', kind: 'menu', name: nm.menu, text: n.menu, style: 'numbers', var: 'interest', pos: pos(1),
                        options: [{ label: n.buy, next: 'catalog' }, { label: n.quote, next: 'name' }, { label: n.seller, next: 'seller' }] },
                    { id: 'catalog', kind: 'message', name: nm.catalog, text: n.catalog, media: [], next: 'menu', pos: pos(2, 0) },
                    { id: 'name', kind: 'question', name: nm.name, text: n.askName, var: 'name', validate: 'text', next: 'email', pos: pos(2, 1) },
                    { id: 'email', kind: 'question', name: nm.email, text: n.askEmail, var: 'email', validate: 'email', next: 'lead', pos: pos(3, 1) },
                    { id: 'lead', kind: 'action', name: nm.lead, action: 'lead', next: 'thanks', pos: pos(4, 1) },
                    { id: 'thanks', kind: 'end', name: nm.thanks, text: n.thanks, pos: pos(5, 1) },
                    { id: 'seller', kind: 'action', name: nm.seller, action: 'human', text: n.sellerText, to: [], bridge: true, pos: pos(2, 2) }
                ]
            }
        },
        {
            key: 'support', name: T.support[0], description: T.support[1],
            definition: {
                mode: 'conversation', start: 'area', trigger: trigger({ first: false }),
                nodes: [
                    { id: 'area', kind: 'menu', name: nm.area, text: `${n.welcome}\n\n${n.area}`, style: 'letters', var: 'area', pos: pos(0),
                        options: [{ label: n.orders, next: 'order' }, { label: n.product, next: 'agent' }, { label: n.other, next: 'agent' }] },
                    { id: 'order', kind: 'question', name: nm.order, text: n.askOrder, var: 'order', validate: 'number', next: 'status', pos: pos(1) },
                    { id: 'status', kind: 'message', name: nm.status, text: n.orderOk, next: 'solved', pos: pos(2) },
                    { id: 'solved', kind: 'menu', name: nm.solved, text: n.solved, style: 'numbers', pos: pos(3),
                        options: [{ label: n.yes, synonyms: 's, sim, yes, y', next: 'rating' }, { label: n.no, next: 'agent' }] },
                    { id: 'rating', kind: 'rating', name: nm.rating, text: n.rating, next: 'bye', pos: pos(4) },
                    { id: 'bye', kind: 'end', name: nm.bye, text: n.bye, pos: pos(5) },
                    { id: 'agent', kind: 'action', name: nm.human, action: 'human', to: [], bridge: true, pos: pos(1, 1) }
                ]
            }
        },
        {
            key: 'faq', name: T.faq[0], description: T.faq[1],
            definition: {
                mode: 'conversation', start: 'ai', trigger: trigger(),
                nodes: [
                    { id: 'ai', kind: 'ai', name: nm.ai, text: n.aiIntro, prompt: n.aiPrompt, faq: n.faq, maxTurns: 8, exitWords: '#', onExit: 'agent', next: 'rating', pos: pos(0) },
                    { id: 'rating', kind: 'rating', name: nm.rating, text: n.rating, next: 'bye', pos: pos(1) },
                    { id: 'bye', kind: 'end', name: nm.bye, text: n.bye, pos: pos(2) },
                    { id: 'agent', kind: 'action', name: nm.human, action: 'human', to: [], bridge: true, pos: pos(1, 1) }
                ]
            }
        },
        {
            key: 'afterHours', name: T.afterHours[0], description: T.afterHours[1],
            definition: {
                mode: 'conversation', start: 'closed', trigger: { any: true, where: 'private', from: 'any', hours: 'outside' },
                settings: { business: { days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' } },
                nodes: [
                    { id: 'closed', kind: 'message', name: nm.closed, text: n.closed, next: 'later', pos: pos(0) },
                    { id: 'later', kind: 'action', name: nm.getback, action: 'schedule', inMinutes: 720, text: n.later, to: [], next: 'done', pos: pos(1) },
                    { id: 'done', kind: 'end', name: nm.end, text: '', pos: pos(2) }
                ]
            }
        },
        {
            key: 'forward', name: T.forward[0], description: T.forward[1],
            definition: {
                mode: 'rule', start: 'copy', trigger: { media: ['image'], from: 'people', people: [], where: 'both' },
                nodes: [{ id: 'copy', kind: 'action', name: nm.copy, action: 'forward', what: 'copy', to: [], template: '📷 {name}', pos: pos(0) }]
            }
        },
        {
            key: 'mirror', name: T.mirror[0], description: T.mirror[1],
            definition: {
                mode: 'rule', start: 'mirror', trigger: { any: true, tags: ['vip'], where: 'private' },
                nodes: [{ id: 'mirror', kind: 'action', name: nm.mirror, action: 'mirror', mode: 'readonly', to: [], pos: pos(0) }]
            }
        }
    ];
}

// the ready ones, then the examples of real businesses, from small to complex (examples.js)
const templates = () => [...build(getSetting('zapbot.lang')), ...require('./examples').examples(getSetting('zapbot.lang'))];

module.exports = { templates };
