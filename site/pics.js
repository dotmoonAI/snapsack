// What the app would write down about these pictures. `back` is how many days ago they were taken.
const P = (id, wide, high, back, en, pt, words, text = '', people = []) => ({ id, wide, high, name: id, time: Date.now() - back * 864e5, about: { en, pt }, seen: { about: en + ' ' + pt, text, people, words: words.split(' '), app: '', kind: '' } });
export default [
  P('s0', 412, 860, 7, 'Dinner at Ana’s, Saturday at eight.', 'Jantar com a Ana, sábado às oito.', 'message chat mensagem conversa dinner dessert food jantar sobremesa comida', 'So what do we do on Saturday? Dinner at my place, at eight. What do I bring? Just bring dessert. And the board game', ['Ana']),
  P('s1', 1280, 800, 20, 'Red running shoes, 89.', 'Tênis vermelho de corrida, 89.', 'sneakers shoes red tenis vermelho sapato buy shop loja comprar', 'Runner One. 89.00 Add to bag. Sizes 38 39 40 41'),
  P('s2', 412, 860, 90, 'The wifi password at Casa Lima.', 'A senha do wifi da Casa Lima.', 'wifi password internet senha code qr rede codigo', 'Casa Lima. Password: limao-siciliano-42'),
  P('s3', 412, 860, 9, 'The way to the beach, 24 minutes.', 'O caminho da praia, 24 minutos.', 'map beach route praia drive mapa rota estrada caminho', '24 min. 18 km. Praia do Forte'),
  P('s4', 412, 860, 2, 'Leo saw the eclipse too.', 'O Leo também viu o eclipse.', 'message chat mensagem conversa eclipse photo roof telhado', 'did you see the eclipse?? YES from the roof. next one is in 2 years', ['Leo']),
  P('s5', 1280, 800, 33, 'A lemon cake, with yogurt.', 'Um bolo de limão, com iogurte.', 'recipe cake lemon bolo baking receita limao iogurte', 'Lemon yogurt cake. 3 eggs. 40 minutes at 180'),
  P('s6', 412, 860, 13, 'São Paulo to Lisbon, seat 23A.', 'São Paulo a Lisboa, assento 23A.', 'flight plane airport passagem voo trip boarding pass ticket viagem aviao embarque', 'GRU LIS. Gate 14. Seat 23A. Boarding 21:40'),
  P('s7', 1280, 800, 4, 'That Rust error, line 4.', 'Aquele erro de Rust, linha 4.', 'error rust code programming bug erro codigo', 'error[E0502]: cannot borrow cards as mutable'),
  P('s8', 412, 860, 45, 'Slow Orbit, by Paper Planets.', 'Slow Orbit, do Paper Planets.', 'song music musica playlist playing tocando banda', 'Slow Orbit. Paper Planets'),
  P('s9', 1280, 800, .4, 'Shapes for a poster.', 'Formas para um cartaz.', 'design poster shapes colors cores desenho drawing formas cartaz pink rosa'),
  P('s10', 1280, 800, 61, 'The second monitor, order 7731.', 'O segundo monitor, pedido 7731.', 'monitor order screen pedido tela receipt recibo compra', 'Thank you! Order 7731. Second monitor. 219.00'),
  P('s11', 412, 860, 70, 'Yellow flowers for grandma, the 14th.', 'Flores amarelas para a vovó, dia 14.', 'message chat mensagem birthday flowers aniversario flores vo avo mae', 'Dont forget grandmas birthday. When is it? the 14th!! she wants flowers. I will bring the yellow ones. she will love that', ['Mom']),
  P('s12', 1280, 800, 17, 'The house, just before sunset.', 'A casa, antes do pôr do sol.', 'game house jogo blocks sunset casa blocos por sol'),
  P('s13', 412, 860, 28, 'Salvador, 29 degrees.', 'Salvador, 29 graus.', 'weather sun tempo clima sol calor hot temperature', 'Salvador 29'),
];
