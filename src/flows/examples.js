/*
 * Examples of Flows taken from what businesses really do on WhatsApp, from small to complex (models of the web, next
 * to the ones of templates.js; a flow made from one starts off):
 *
 *   small    🍕 Pizzeria          the menu, the hours and the address, an order with a person
 *   medium   💇 Beauty salon      a booking: the service, the day, the period, the name; the owner notified
 *   large    🦷 Dental clinic     booking with the health plan, rescheduling, plans accepted, an emergency apart
 *   complex  🏠 Real estate       buy/rent/list: the lead qualified by budget (hot or cold), financing, doubts with AI,
 *                                a visit, a follow-up the next day
 *   complex  📦 Online store      after-sales: tracking, exchange or return (the 7 days of regret), the invoice, a
 *                                returning customer greeted apart, a rating
 *
 * Each one has its own words (pizza, salão, consulta, imóvel, pedido...): they do not take the "hi" of the others.
 */

const pos = (i, j = 0) => ({ x: 40 + j * 260, y: 40 + i * 150 });

function examples(lang) {
    const pt = lang === 'pt_BR';
    const s = (ptText, enText) => (pt ? ptText : enText);
    const words = (ptList, enList) => (pt ? ptList : enList);
    const trigger = (keywords, extra = {}) => ({ keywords, first: false, where: 'private', from: 'any', hours: 'always', ...extra });

    return [
        {
            key: 'pizzeria', name: s('🍕 Pizzaria (pequeno)', '🍕 Pizzeria (small)'),
            description: s('O cardápio, o horário e o endereço, e o pedido com uma pessoa: o que toda pizzaria responde o dia inteiro.',
                'The menu, the hours and the address, and the order with a person: what every pizzeria answers all day.'),
            definition: {
                mode: 'conversation', start: 'menu', trigger: trigger(words(['pizza', 'pizzaria', 'cardápio', 'cardapio', 'delivery'], ['pizza', 'pizzeria', 'menu', 'delivery'])),
                nodes: [
                    { id: 'menu', kind: 'menu', name: 'Menu', style: 'numbers', var: 'choice', pos: pos(0),
                        text: s('Olá {first_name}! 🍕 Aqui é a Pizzaria Forno a Lenha. O que você quer?', 'Hi {first_name}! 🍕 This is Wood Oven Pizzeria. What would you like?'),
                        options: [{ label: s('Ver o cardápio', 'See the menu'), next: 'catalog' }, { label: s('Fazer um pedido', 'Place an order'), next: 'order' },
                            { label: s('Horário e endereço', 'Hours and address'), next: 'hours' }] },
                    { id: 'catalog', kind: 'message', name: s('Cardápio', 'Menu'), media: [], next: 'menu', pos: pos(1, 0),
                        text: s('Nosso cardápio 👇 (anexe a foto do cardápio aqui na web)\nBroto R$ 35 · Média R$ 55 · Grande R$ 69 · até 2 sabores.',
                            'Our menu 👇 (attach the photo of the menu here in the web)\nSmall $9 · Medium $14 · Large $18 · up to 2 flavors.') },
                    { id: 'hours', kind: 'end', name: s('Horário', 'Hours'), pos: pos(1, 2),
                        text: s('🕖 Terça a domingo, das 18h às 23h30.\n📍 Rua das Flores, 120 · Centro\n🛵 Entregamos num raio de 6 km (taxa R$ 6).',
                            '🕖 Tuesday to Sunday, 6 pm to 11:30 pm.\n📍 120 Flower St · Downtown\n🛵 Delivery within 4 miles ($2 fee).') },
                    { id: 'order', kind: 'action', name: s('Atendente', 'Attendant'), action: 'human', to: [], bridge: true, pos: pos(1, 1),
                        text: s('👨‍🍳 Já vamos anotar o seu pedido! Pode mandar os sabores, o tamanho e o endereço.', '👨‍🍳 We will take your order now! Send the flavors, the size and the address.') }
                ]
            }
        },
        {
            key: 'salon', name: s('💇 Salão de beleza (médio)', '💇 Beauty salon (medium)'),
            description: s('Um agendamento: o serviço, o dia, o período e o nome; a dona é avisada e o cliente recebe a confirmação.',
                'A booking: the service, the day, the period and the name; the owner is told and the client gets the confirmation.'),
            definition: {
                mode: 'conversation', start: 'service', trigger: trigger(words(['agendar', 'horário', 'horario', 'salão', 'salao', 'corte', 'unha'], ['book', 'appointment', 'salon', 'haircut', 'nails'])),
                nodes: [
                    { id: 'service', kind: 'menu', name: s('Serviço', 'Service'), style: 'numbers', var: 'service', pos: pos(0),
                        text: s('Oi {first_name}! 💇 Que bom te ver por aqui. Qual serviço você quer agendar?', 'Hi {first_name}! 💇 Nice to see you. Which service do you want to book?'),
                        options: [{ label: s('Corte', 'Haircut'), next: 'day' }, { label: s('Escova', 'Blow-dry'), next: 'day' }, { label: s('Coloração', 'Coloring'), next: 'day' },
                            { label: s('Manicure e pedicure', 'Manicure and pedicure'), next: 'day' }, { label: s('Outro (falar com a gente)', 'Something else (talk to us)'), next: 'human' }] },
                    { id: 'day', kind: 'question', name: s('Dia', 'Day'), var: 'day', validate: 'date', pos: pos(1),
                        text: s('Para qual dia? (ex.: 15/12)', 'Which day? (e.g. 12/15)'), invalidText: s('Me manda só a data, tipo 15/12 🙂', 'Just the date, like 12/15 🙂'), next: 'period' },
                    { id: 'period', kind: 'menu', name: s('Período', 'Period'), style: 'letters', var: 'period', pos: pos(2),
                        text: s('Qual período?', 'Which time of day?'),
                        options: [{ label: s('Manhã (9h–12h)', 'Morning (9–12)'), next: 'name' }, { label: s('Tarde (13h–18h)', 'Afternoon (1–6 pm)'), next: 'name' },
                            { label: s('Noite (18h–20h)', 'Evening (6–8 pm)'), next: 'name' }] },
                    { id: 'name', kind: 'question', name: s('Nome', 'Name'), var: 'name', validate: 'text', pos: pos(3), text: s('E o seu nome completo?', 'And your full name?'), next: 'lead' },
                    { id: 'lead', kind: 'action', name: 'Lead', action: 'lead', next: 'notify', pos: pos(4) },
                    { id: 'notify', kind: 'action', name: s('Avisar a dona', 'Tell the owner'), action: 'notify', to: [], next: 'done', pos: pos(5),
                        text: s('💇 Novo pedido de horário: {var.service} · {var.day} · {var.period} · {var.name} (+{number})', '💇 New booking request: {var.service} · {var.day} · {var.period} · {var.name} (+{number})') },
                    { id: 'done', kind: 'end', name: s('Confirmação', 'Confirmation'), pos: pos(6),
                        text: s('Prontinho, {var.name}! ✅ Pedimos {var.service} para {var.day} ({var.period}). Confirmamos o horário exato por aqui em breve.',
                            'All set, {var.name}! ✅ We asked for {var.service} on {var.day} ({var.period}). We confirm the exact time here soon.') },
                    { id: 'human', kind: 'action', name: s('Atendente', 'Attendant'), action: 'human', to: [], bridge: false, pos: pos(1, 1),
                        text: s('Já te chamamos por aqui! 💬', 'We will talk to you here soon! 💬') }
                ]
            }
        },
        {
            key: 'clinic', name: s('🦷 Clínica odontológica (grande)', '🦷 Dental clinic (large)'),
            description: s('Agendar com o convênio e a especialidade, remarcar ou cancelar, os convênios aceitos, e a urgência separada (dor forte vai direto para a recepção).',
                'Booking with the health plan and the specialty, rescheduling or canceling, the plans accepted, and an emergency apart (strong pain goes straight to the front desk).'),
            definition: {
                mode: 'conversation', start: 'welcome', trigger: trigger(words(['consulta', 'dentista', 'dente', 'clínica', 'clinica', 'dor'], ['dentist', 'tooth', 'clinic', 'toothache'])),
                nodes: [
                    { id: 'welcome', kind: 'menu', name: 'Menu', style: 'numbers', var: 'reason', pos: pos(0, 1),
                        text: s('Olá {first_name}! 🦷 Clínica Sorriso. Como podemos ajudar?', 'Hi {first_name}! 🦷 Smile Dental Clinic. How can we help?'),
                        options: [{ label: s('Agendar uma consulta', 'Book an appointment'), next: 'name' }, { label: s('Remarcar ou cancelar', 'Reschedule or cancel'), next: 'reschedule' },
                            { label: s('Convênios aceitos', 'Plans accepted'), next: 'plans' }, { label: s('Estou com dor / urgência', 'I am in pain / emergency'), next: 'urgent' },
                            { label: s('Falar com a recepção', 'Talk to the front desk'), next: 'desk' }] },
                    { id: 'name', kind: 'question', name: s('Nome', 'Name'), var: 'name', validate: 'text', pos: pos(1, 0), text: s('Qual o nome do paciente?', 'What is the patient\'s name?'), next: 'cpf' },
                    { id: 'cpf', kind: 'question', name: 'CPF', var: 'cpf', validate: pt ? 'cpf' : 'text', pos: pos(2, 0),
                        text: s('E o CPF do paciente? (só os números)', 'And the patient\'s ID or date of birth?'), invalidText: s('O CPF tem 11 números 🙂', ''), next: 'plan' },
                    { id: 'plan', kind: 'menu', name: s('Convênio', 'Plan'), style: 'numbers', var: 'plan', pos: pos(3, 0), text: s('Particular ou convênio?', 'Private or a health plan?'),
                        options: [{ label: s('Particular', 'Private'), next: 'specialty' }, { label: 'Amil Dental', next: 'card' }, { label: 'OdontoPrev', next: 'card' },
                            { label: 'SulAmérica Odonto', next: 'card' }, { label: s('Outro convênio', 'Another plan'), next: 'card' }] },
                    { id: 'card', kind: 'question', name: s('Carteirinha', 'Card'), var: 'card', validate: 'text', pos: pos(4, 0),
                        text: s('Qual o número da carteirinha do convênio?', 'What is the number of the plan card?'), next: 'specialty' },
                    { id: 'specialty', kind: 'menu', name: s('Especialidade', 'Specialty'), style: 'letters', var: 'specialty', pos: pos(5, 0), text: s('Qual o tipo de atendimento?', 'What kind of care?'),
                        options: [{ label: s('Avaliação / limpeza', 'Check-up / cleaning'), next: 'when' }, { label: s('Canal', 'Root canal'), next: 'when' },
                            { label: s('Aparelho (ortodontia)', 'Braces (orthodontics)'), next: 'when' }, { label: s('Implante', 'Implant'), next: 'when' },
                            { label: s('Clareamento', 'Whitening'), next: 'when' }] },
                    { id: 'when', kind: 'question', name: s('Data', 'Date'), var: 'date', validate: 'date', pos: pos(6, 0), text: s('Qual dia seria melhor? (ex.: 18/12)', 'Which day works best? (e.g. 12/18)'), next: 'period' },
                    { id: 'period', kind: 'menu', name: s('Período', 'Period'), style: 'numbers', var: 'period', pos: pos(7, 0), text: s('Manhã ou tarde?', 'Morning or afternoon?'),
                        options: [{ label: s('Manhã', 'Morning'), next: 'lead' }, { label: s('Tarde', 'Afternoon'), next: 'lead' }] },
                    { id: 'lead', kind: 'action', name: 'Lead', action: 'lead', next: 'tag', pos: pos(8, 0) },
                    { id: 'tag', kind: 'action', name: s('Etiqueta paciente', 'Tag patient'), action: 'tag', tags: ['paciente'], next: 'notify', pos: pos(9, 0) },
                    { id: 'notify', kind: 'action', name: s('Avisar a recepção', 'Tell the front desk'), action: 'notify', to: [], next: 'booked', pos: pos(10, 0),
                        text: s('🦷 Agendamento: {var.name} · {var.plan} {var.card} · {var.specialty} · {var.date} ({var.period}) · +{number}',
                            '🦷 Booking: {var.name} · {var.plan} {var.card} · {var.specialty} · {var.date} ({var.period}) · +{number}') },
                    { id: 'booked', kind: 'end', name: s('Solicitado', 'Requested'), pos: pos(11, 0),
                        text: s('Pedido recebido, {var.name}! ✅ A recepção confirma o horário por aqui. Chegue 10 minutos antes com um documento{var.card}.',
                            'Request received, {var.name}! ✅ The front desk confirms the time here. Come 10 minutes early with an ID.') },
                    { id: 'reschedule', kind: 'question', name: s('Remarcar', 'Reschedule'), var: 'name', validate: 'text', pos: pos(1, 1),
                        text: s('Qual o nome do paciente e a data da consulta marcada?', 'The patient\'s name and the date of the appointment?'), next: 'desk' },
                    { id: 'plans', kind: 'message', name: s('Convênios', 'Plans'), pos: pos(1, 2), next: 'welcome',
                        text: s('Aceitamos: Amil Dental, OdontoPrev, SulAmérica Odonto, Bradesco Dental e MetLife. Particular: avaliação R$ 120 (abatida no tratamento).',
                            'We accept: Delta Dental, MetLife, Cigna, Aetna and Guardian. Private: a check-up is $60 (taken off the treatment).') },
                    { id: 'urgent', kind: 'message', name: s('Urgência', 'Emergency'), pos: pos(1, 3), next: 'desk',
                        text: s('🚨 Sentimos muito! Se houver sangramento que não para, inchaço no rosto ou febre, procure um pronto-socorro agora. Vamos te encaixar hoje: a recepção já vai falar com você.',
                            '🚨 We are sorry! If there is bleeding that does not stop, a swollen face or fever, go to an emergency room now. We will fit you in today: the front desk will talk to you now.') },
                    { id: 'desk', kind: 'action', name: s('Recepção', 'Front desk'), action: 'human', to: [], bridge: true, pos: pos(2, 2),
                        text: s('👩‍⚕️ A recepção já vai falar com você.', '👩‍⚕️ The front desk will talk to you now.') }
                ]
            }
        },
        {
            key: 'realEstate', name: s('🏠 Imobiliária (complexo)', '🏠 Real estate (complex)'),
            description: s('Comprar, alugar ou anunciar: o lead qualificado pelo orçamento (quente vai para o corretor na hora, frio recebe um retorno no dia seguinte), financiamento, dúvidas com IA e visita.',
                'Buy, rent or list: the lead qualified by budget (a hot one goes to an agent at once, a cold one gets a follow-up the next day), financing, doubts with AI and a visit.'),
            definition: {
                mode: 'conversation', start: 'intent', trigger: trigger(words(['imóvel', 'imovel', 'apartamento', 'casa', 'aluguel', 'comprar'], ['property', 'apartment', 'house', 'rent', 'buy'])),
                nodes: [
                    { id: 'intent', kind: 'menu', name: s('Objetivo', 'Goal'), style: 'numbers', var: 'goal', pos: pos(0, 1),
                        text: s('Olá {first_name}! 🏠 Imobiliária Lar Ideal. Você quer:', 'Hi {first_name}! 🏠 Ideal Home Realty. You want to:'),
                        options: [{ label: s('Comprar', 'Buy'), next: 'type' }, { label: s('Alugar', 'Rent'), next: 'type' }, { label: s('Anunciar o meu imóvel', 'List my property'), next: 'listAddress' },
                            { label: s('Tirar uma dúvida', 'Ask a question'), next: 'ai' }] },
                    { id: 'type', kind: 'menu', name: s('Tipo', 'Type'), style: 'letters', var: 'type', pos: pos(1, 0), text: s('Que tipo de imóvel?', 'What kind of property?'),
                        options: [{ label: s('Apartamento', 'Apartment'), next: 'region' }, { label: s('Casa', 'House'), next: 'region' }, { label: s('Comercial', 'Commercial'), next: 'region' }] },
                    { id: 'region', kind: 'question', name: s('Região', 'Area'), var: 'region', validate: 'text', pos: pos(2, 0), text: s('Em qual bairro ou região?', 'Which neighborhood or area?'), next: 'budget' },
                    { id: 'budget', kind: 'question', name: s('Orçamento', 'Budget'), var: 'budget', validate: 'number', pos: pos(3, 0),
                        text: s('Até quanto você pretende investir? (só o número; aluguel: o valor por mês)', 'Up to how much do you plan to spend? (just the number; rent: per month)'),
                        invalidText: s('Só o número, por favor, ex.: 450000', 'Just the number, please, e.g. 450000'), next: 'isBuy' },
                    { id: 'isBuy', kind: 'condition', name: s('Compra?', 'Buying?'), pos: pos(4, 0),
                        rules: [{ kind: 'var', var: 'goal', op: 'eq', value: s('Comprar', 'Buy'), next: 'financing' }], else: 'qualify' },
                    { id: 'financing', kind: 'question', name: s('Financiamento', 'Financing'), var: 'financing', validate: 'yesno', pos: pos(5, 0),
                        text: s('Vai usar financiamento? (sim/não)', 'Will you use financing? (yes/no)'), next: 'qualify' },
                    { id: 'qualify', kind: 'condition', name: s('Qualificar', 'Qualify'), pos: pos(6, 0),
                        rules: [{ kind: 'var', var: 'budget', op: 'gt', value: '400000', next: 'hot' }, { kind: 'var', var: 'budget', op: 'gt', value: '3000', next: 'warm' }], else: 'cold' },
                    { id: 'hot', kind: 'action', name: s('Lead quente', 'Hot lead'), action: 'tag', tags: ['lead-quente'], next: 'hotNotify', pos: pos(7, 0) },
                    { id: 'hotNotify', kind: 'action', name: s('Avisar corretor', 'Tell an agent'), action: 'notify', to: [], next: 'agent', pos: pos(8, 0),
                        text: s('🔥 Lead quente: {var.goal} {var.type} em {var.region}, até {var.budget}, financiamento: {var.financing} · {name} +{number}',
                            '🔥 Hot lead: {var.goal} {var.type} in {var.region}, up to {var.budget}, financing: {var.financing} · {name} +{number}') },
                    { id: 'agent', kind: 'action', name: s('Corretor', 'Agent'), action: 'human', to: [], bridge: true, pos: pos(9, 0),
                        text: s('Um corretor especialista em {var.region} já vai falar com você! 🤝', 'An agent who knows {var.region} will talk to you now! 🤝') },
                    { id: 'warm', kind: 'action', name: 'Lead', action: 'lead', next: 'visit', pos: pos(7, 1) },
                    { id: 'visit', kind: 'menu', name: s('Visita', 'Visit'), style: 'numbers', var: 'visit', pos: pos(8, 1),
                        text: s('Separamos opções em {var.region} para você. Quer agendar uma visita?', 'We picked options in {var.region} for you. Want to book a visit?'),
                        options: [{ label: s('Sim, quero visitar', 'Yes, I want to visit'), next: 'agent' }, { label: s('Prefiro receber por aqui primeiro', 'Send them here first'), next: 'followup' }] },
                    { id: 'cold', kind: 'action', name: s('Lead frio', 'Cold lead'), action: 'tag', tags: ['lead-frio'], next: 'coldLead', pos: pos(7, 2) },
                    { id: 'coldLead', kind: 'action', name: 'Lead', action: 'lead', next: 'followup', pos: pos(8, 2) },
                    { id: 'followup', kind: 'action', name: s('Retorno amanhã', 'Follow up tomorrow'), action: 'schedule', inMinutes: 1440, to: [], next: 'sent', pos: pos(9, 2),
                        text: s('Retornar para {name} (+{number}) com opções de {var.type} em {var.region}', 'Get back to {name} (+{number}) with {var.type} options in {var.region}') },
                    { id: 'sent', kind: 'end', name: s('Até logo', 'Bye'), pos: pos(10, 2),
                        text: s('Combinado! 📩 Amanhã te mandamos as melhores opções por aqui. Qualquer coisa, é só chamar.', 'Deal! 📩 Tomorrow we send you the best options here. Anything else, just text us.') },
                    { id: 'listAddress', kind: 'question', name: s('Endereço', 'Address'), var: 'address', validate: 'text', pos: pos(1, 3), text: s('Qual o endereço do imóvel?', 'What is the address of the property?'), next: 'listPrice' },
                    { id: 'listPrice', kind: 'question', name: s('Valor', 'Price'), var: 'price', validate: 'number', pos: pos(2, 3), text: s('E o valor pretendido? (só o número)', 'And the asking price? (just the number)'), next: 'listLead' },
                    { id: 'listLead', kind: 'action', name: 'Lead', action: 'lead', next: 'agent', pos: pos(3, 3) },
                    { id: 'ai', kind: 'ai', name: s('Dúvidas', 'Questions'), pos: pos(1, 4), maxTurns: 6, exitWords: '#', onExit: 'agent', next: 'rating',
                        text: s('Pode perguntar! Sobre documentos, financiamento, fiador, taxas... Digite # para falar com um corretor.', 'Ask away! About documents, financing, guarantor, fees... Type # to talk to an agent.'),
                        prompt: s('Você é o atendimento de uma imobiliária. Seja curto, claro e não invente valores de imóveis.', 'You are the service of a real estate agency. Be short and clear, never make up property prices.'),
                        faq: s('Aluguel: fiador, seguro-fiança ou título de capitalização. Documentos: RG, CPF, comprovante de renda (3x o aluguel) e de residência.\nCompra: financiamento pela Caixa ou bancos privados, entrada a partir de 20%, ITBI de 2% a 3% e escritura por conta do comprador.\nComissão de venda: 6% paga pelo vendedor.',
                            'Rent: a guarantor or a deposit insurance. Documents: ID, proof of income (3x the rent) and of address.\nBuying: mortgages from the banks, a down payment from 20%, closing costs of 2% to 5% paid by the buyer.\nSale commission: 6% paid by the seller.') },
                    { id: 'rating', kind: 'rating', name: s('Nota', 'Rating'), pos: pos(2, 4), text: s('De 1 a 5, te ajudamos?', 'From 1 to 5, did we help?'), next: 'bye' },
                    { id: 'bye', kind: 'end', name: s('Tchau', 'Bye'), pos: pos(3, 4), text: s('Obrigado! 🏠💚', 'Thank you! 🏠💚') }
                ]
            }
        },
        {
            key: 'store', name: s('📦 Loja online: pós-venda (complexo)', '📦 Online store: after-sales (complex)'),
            description: s('Rastrear o pedido, troca ou devolução (o arrependimento em 7 dias do CDC), a nota fiscal; quem já foi atendido é recebido de outro jeito, fora do horário avisa, e no fim uma nota.',
                'Tracking, exchange or return (a 30-day return policy), the invoice; a returning customer is greeted apart, out of hours it says so, and a rating at the end.'),
            definition: {
                mode: 'conversation', start: 'hours', trigger: trigger(words(['pedido', 'rastrear', 'troca', 'devolução', 'devolucao', 'nota fiscal', 'entrega'], ['order', 'tracking', 'exchange', 'return', 'refund', 'invoice'])),
                settings: { business: { days: [1, 2, 3, 4, 5, 6], from: '08:00', to: '20:00' } },
                nodes: [
                    { id: 'hours', kind: 'condition', name: s('Horário?', 'Open?'), pos: pos(0, 1), rules: [{ kind: 'hours', value: 'outside', next: 'closedNote' }], else: 'seen' },
                    { id: 'closedNote', kind: 'message', name: s('Fora do horário', 'Closed'), pos: pos(0, 2), next: 'seen',
                        text: s('🌙 Nosso time responde de segunda a sábado, das 8h às 20h, mas eu já consigo resolver muita coisa por aqui!', '🌙 Our team answers Monday to Saturday, 8 am to 8 pm, but I can solve a lot right here!') },
                    { id: 'seen', kind: 'condition', name: s('Já atendido?', 'Seen before?'), pos: pos(1, 1), rules: [{ kind: 'seen', next: 'again' }], else: 'welcome' },
                    { id: 'welcome', kind: 'message', name: s('Boas-vindas', 'Welcome'), pos: pos(2, 0), next: 'menu', text: s('Olá {first_name}! 📦 Aqui é o pós-venda da Loja Bela Casa.', 'Hi {first_name}! 📦 This is the after-sales of Bela Casa Store.') },
                    { id: 'again', kind: 'message', name: s('De novo', 'Again'), pos: pos(2, 2), next: 'menu', text: s('Que bom te ver de novo, {first_name}! 😊', 'Good to see you again, {first_name}! 😊') },
                    { id: 'menu', kind: 'menu', name: 'Menu', style: 'numbers', var: 'topic', pos: pos(3, 1), text: s('Como posso ajudar?', 'How can I help?'),
                        options: [{ label: s('Rastrear meu pedido', 'Track my order'), next: 'trackOrder' }, { label: s('Troca ou devolução', 'Exchange or return'), next: 'returnOrder' },
                            { label: s('Nota fiscal', 'Invoice'), next: 'invoiceOrder' }, { label: s('Falar com um atendente', 'Talk to an agent'), next: 'agent' }] },
                    { id: 'trackOrder', kind: 'question', name: s('Pedido', 'Order'), var: 'order', validate: 'number', pos: pos(4, 0), text: s('Qual o número do pedido? (só os números, está no e-mail da compra)', 'What is the order number? (only the digits, it is in the purchase email)'), next: 'track' },
                    { id: 'track', kind: 'message', name: s('Rastreio', 'Tracking'), pos: pos(5, 0), next: 'solved',
                        text: s('🚚 O pedido {var.order} foi enviado! Acompanhe pelo código que chegou no seu e-mail em https://rastreamento.correios.com.br. O prazo conta em dias úteis a partir do envio.',
                            '🚚 Order {var.order} was shipped! Follow it with the code in your email. Delivery days count from the shipping date.') },
                    { id: 'returnOrder', kind: 'question', name: s('Pedido da troca', 'Order to return'), var: 'order', validate: 'number', pos: pos(4, 1), text: s('Qual o número do pedido?', 'What is the order number?'), next: 'reason' },
                    { id: 'reason', kind: 'menu', name: s('Motivo', 'Reason'), style: 'letters', var: 'reason', pos: pos(5, 1), text: s('Qual o motivo?', 'What is the reason?'),
                        options: [{ label: s('Veio com defeito', 'It arrived broken'), next: 'photo' }, { label: s('Tamanho ou cor errados', 'Wrong size or color'), next: 'delivered' },
                            { label: s('Me arrependi da compra', 'I changed my mind'), next: 'delivered' }] },
                    { id: 'photo', kind: 'question', name: s('Foto do defeito', 'Photo of the damage'), var: 'damage', validate: 'text', pos: pos(6, 1),
                        text: s('Sinto muito! 😔 Descreva o defeito (e mande uma foto aqui na conversa, ajuda muito).', 'I am sorry! 😔 Describe the damage (and send a photo here, it helps a lot).'), next: 'delivered' },
                    { id: 'delivered', kind: 'question', name: s('Data de entrega', 'Delivery date'), var: 'deliveredAt', validate: 'date', pos: pos(7, 1),
                        text: s('Em que dia o pedido chegou? (ex.: 02/12)', 'Which day did the order arrive? (e.g. 12/02)'), next: 'regret' },
                    { id: 'regret', kind: 'condition', name: s('Arrependimento?', 'Changed mind?'), pos: pos(8, 1),
                        rules: [{ kind: 'var', var: 'reason', op: 'contains', value: s('arrependi', 'changed my mind'), next: 'cdc' }], else: 'returnTag' },
                    { id: 'cdc', kind: 'message', name: s('7 dias (CDC)', 'Return policy'), pos: pos(9, 0), next: 'returnTag',
                        text: s('📜 Pelo Código de Defesa do Consumidor (art. 49), compras pela internet podem ser devolvidas em até 7 dias corridos do recebimento, com reembolso integral, inclusive do frete.',
                            '📜 Our policy: items can be returned within 30 days of delivery, unused and in the original package, for a full refund.') },
                    { id: 'returnTag', kind: 'action', name: s('Etiqueta troca', 'Tag return'), action: 'tag', tags: ['troca'], next: 'returnLead', pos: pos(9, 1) },
                    { id: 'returnLead', kind: 'action', name: s('Registrar', 'Record'), action: 'lead', next: 'returnNotify', pos: pos(10, 1) },
                    { id: 'returnNotify', kind: 'action', name: s('Avisar o time', 'Tell the team'), action: 'notify', to: [], next: 'returnCheck', pos: pos(11, 1),
                        text: s('📦 Troca/devolução: pedido {var.order} · {var.reason} · entregue em {var.deliveredAt} · {var.damage} · {name} +{number}',
                            '📦 Return: order {var.order} · {var.reason} · delivered {var.deliveredAt} · {var.damage} · {name} +{number}') },
                    { id: 'returnCheck', kind: 'action', name: s('Conferir em 48h', 'Check in 48h'), action: 'schedule', inMinutes: 2880, to: [], next: 'returnDone', pos: pos(12, 1),
                        text: s('Conferir se a troca do pedido {var.order} de {name} já tem a etiqueta de postagem', 'Check whether the return of order {var.order} from {name} has its shipping label') },
                    { id: 'returnDone', kind: 'message', name: s('Troca aberta', 'Return opened'), pos: pos(13, 1), next: 'rating',
                        text: s('✅ Pronto! Em até 2 dias úteis mandamos por aqui o código de postagem reversa (é grátis: é só levar numa agência dos Correios).',
                            '✅ Done! Within 2 business days we send the return label here (it is free).') },
                    { id: 'invoiceOrder', kind: 'question', name: s('Pedido da nota', 'Order of the invoice'), var: 'order', validate: 'number', pos: pos(4, 2), text: s('Qual o número do pedido?', 'What is the order number?'), next: 'invoiceMail' },
                    { id: 'invoiceMail', kind: 'question', name: 'E-mail', var: 'email', validate: 'email', pos: pos(5, 2), text: s('Para qual e-mail mando a nota fiscal?', 'Which email should get the invoice?'), next: 'invoiceNotify' },
                    { id: 'invoiceNotify', kind: 'action', name: s('Pedir a nota', 'Ask for the invoice'), action: 'notify', to: [], next: 'invoiceDone', pos: pos(6, 2),
                        text: s('🧾 Reenviar a NF do pedido {var.order} para {var.email} ({name} +{number})', '🧾 Resend the invoice of order {var.order} to {var.email} ({name} +{number})') },
                    { id: 'invoiceDone', kind: 'message', name: s('Nota a caminho', 'Invoice on its way'), pos: pos(7, 2), next: 'rating', text: s('🧾 Em instantes a nota chega em {var.email}.', '🧾 The invoice gets to {var.email} in a moment.') },
                    { id: 'solved', kind: 'menu', name: s('Resolveu?', 'Solved?'), style: 'numbers', pos: pos(6, 0), text: s('Isso resolveu?', 'Did that solve it?'),
                        options: [{ label: s('Sim', 'Yes'), synonyms: 's, sim, yes, y', next: 'rating' }, { label: s('Não, quero um atendente', 'No, I want an agent'), next: 'agent' }] },
                    { id: 'rating', kind: 'rating', name: s('Nota', 'Rating'), pos: pos(14, 1), text: s('De 1 a 5, como foi o atendimento?', 'From 1 to 5, how was the service?'), next: 'bye' },
                    { id: 'bye', kind: 'end', name: s('Tchau', 'Bye'), pos: pos(15, 1), text: s('Obrigado pela preferência! 💚', 'Thank you for shopping with us! 💚') },
                    { id: 'agent', kind: 'action', name: s('Atendente', 'Agent'), action: 'human', to: [], bridge: true, pos: pos(4, 3),
                        text: s('👤 Um atendente já vai falar com você.', '👤 An agent will talk to you now.') }
                ]
            }
        }
    ];
}

/*
 * Boot: each example not created yet becomes a flow in the list, off, with "🧪 Example ·" before its name (it is only a
 * model to look at, copy or turn on); remembered in flows.examples, so one you removed does not come back.
 * @returns {Promise<string[]>} the keys created now
 */
async function loadFlowExamples() {
    const { getSetting, setSetting } = require('../settings');
    const { printError, printInfo } = require('../log');
    try {
        const lang = getSetting('zapbot.lang');
        const done = getSetting('flows.examples');
        const fresh = examples(lang).filter(e => !done.includes(e.key.toLowerCase()));
        if (!fresh.length) return [];
        const store = require('./store');
        const label = lang === 'pt_BR' ? '🧪 Exemplo' : '🧪 Example';
        for (const e of fresh) await store.insertFlow({ name: `${label} · ${e.name}`, enabled: false, priority: 900, definition: e.definition });
        await setSetting('flows.examples', [...done, ...fresh.map(e => e.key.toLowerCase())]);
        printInfo(`[examples] Flows: ${fresh.map(e => e.key).join(', ')} (off)`);
        return fresh.map(e => e.key);
    } catch (err) {
        printError('[examples] Flows:', err.message); // the boot goes on without them
        return [];
    }
}

module.exports = { examples, loadFlowExamples };
