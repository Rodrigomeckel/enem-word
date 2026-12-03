-- Gerado por scripts/generate-seed.mjs — não edite à mão.
begin;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (1, 'Matemática', 'Funções', 'Função afim', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'Dada a função f(x) = 2x + 3, o valor de f(5) é:', null, '["10","11","13","15","17"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (1, 'C', 'Substituindo x por 5: f(5) = 2 · 5 + 3 = 10 + 3 = 13.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (2, 'Matemática', 'Porcentagem', 'Desconto', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'Uma mochila custa R$ 200,00 e está com 15% de desconto. Quanto o cliente pagará por ela?', null, '["R$ 30,00","R$ 150,00","R$ 165,00","R$ 170,00","R$ 185,00"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (2, 'D', 'O desconto é 0,15 × 200 = 30. Logo, o cliente paga 200 − 30 = R$ 170,00 (o mesmo que 85% de 200).')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (3, 'Matemática', 'Proporcionalidade', 'Grandezas inversamente proporcionais', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Três pedreiros constroem um muro em 12 dias, trabalhando no mesmo ritmo. Quantos dias levariam quatro pedreiros para construir o mesmo muro?', null, '["16 dias","9 dias","8 dias","6 dias","10 dias"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (3, 'B', 'Mais pedreiros, menos dias: as grandezas são inversamente proporcionais. 3 × 12 = 4 × x, então x = 36 ÷ 4 = 9 dias.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (4, 'Matemática', 'Estatística', 'Média aritmética', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'As notas de um aluno em cinco provas foram 6, 7, 8, 9 e 10. A média aritmética dessas notas é:', null, '["6,5","7","7,5","8","8,5"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (4, 'D', 'A soma é 6 + 7 + 8 + 9 + 10 = 40. Dividindo por 5 provas, a média é 8.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (5, 'Matemática', 'Probabilidade', 'Probabilidade simples', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Uma urna contém 4 bolas vermelhas e 6 azuis, idênticas exceto pela cor. Retirando-se uma bola ao acaso, a probabilidade de que ela seja vermelha é:', null, '["1/4","2/5","3/5","1/2","2/3"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (5, 'B', 'Há 4 casos favoráveis em 10 possíveis: 4/10 = 2/5.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (6, 'Matemática', 'Geometria', 'Área do círculo', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Um canteiro circular tem 3 m de raio. Adotando π = 3, a área do canteiro, em m², é:', null, '["27","18","9","36","81"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (6, 'A', 'A = π · r² = 3 · 3² = 3 · 9 = 27 m².')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (7, 'Matemática', 'Funções', 'Função quadrática', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'O vértice da parábola que representa f(x) = x² − 4x + 3 tem abscissa igual a:', null, '["−4","−2","0","1","2"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (7, 'E', 'A abscissa do vértice é x = −b / (2a) = −(−4) / (2 · 1) = 2.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (8, 'Matemática', 'Porcentagem', 'Aumentos e descontos sucessivos', null, 'Difícil', 'treino', 'Criada para treinamento (ENEM World)', 'O preço de um produto sofreu um aumento de 20% e, em seguida, um desconto de 20%. Em relação ao preço inicial, o preço final ficou:', null, '["igual","4% menor","4% maior","2% menor","20% menor"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (8, 'B', 'Os percentuais incidem sobre bases diferentes: 1,20 × 0,80 = 0,96. O preço final é 96% do inicial, ou seja, 4% menor.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (9, 'Natureza', 'Biologia', 'Fotossíntese', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'Durante a fotossíntese, as plantas absorvem da atmosfera, principalmente, o gás:', null, '["oxigênio","gás carbônico","nitrogênio","hidrogênio","metano"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (9, 'B', 'Na fotossíntese, o CO₂ (gás carbônico) e a água, com energia luminosa, formam glicose e liberam O₂.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (10, 'Natureza', 'Física', 'Velocidade média', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'Um carro percorre 180 km em 2 horas. Sua velocidade média nesse trajeto é de:', null, '["360 km/h","60 km/h","80 km/h","100 km/h","90 km/h"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (10, 'E', 'Velocidade média = distância ÷ tempo = 180 km ÷ 2 h = 90 km/h.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (11, 'Natureza', 'Química', 'pH e acidez', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'Uma solução aquosa com pH igual a 3, a 25 °C, é classificada como:', null, '["básica","neutra","ácida","insolúvel","inerte"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (11, 'C', 'A 25 °C, pH menor que 7 indica solução ácida; igual a 7, neutra; maior que 7, básica.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (12, 'Natureza', 'Biologia', 'Cadeias alimentares', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'Em uma cadeia alimentar, os organismos capazes de produzir a própria matéria orgânica por fotossíntese são chamados de:', null, '["decompositores","consumidores primários","consumidores secundários","produtores","predadores de topo"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (12, 'D', 'Os produtores (plantas, algas e algumas bactérias) sintetizam matéria orgânica e formam a base da cadeia alimentar.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (13, 'Natureza', 'Física', 'Densidade', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'O gelo flutua na água líquida porque, no estado sólido, a água:', null, '["tem densidade menor do que no estado líquido","tem massa maior do que no estado líquido","está mais quente do que a água líquida","ocupa menos volume do que no estado líquido","sofre pressão maior do que a água líquida"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (13, 'A', 'Ao congelar, a água se organiza em uma estrutura mais espaçada e ocupa maior volume para a mesma massa: a densidade diminui e o gelo flutua.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (14, 'Natureza', 'Biologia', 'Ecologia e meio ambiente', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'A queima de combustíveis fósseis intensifica o efeito estufa principalmente por liberar na atmosfera:', null, '["hélio","argônio","nitrogênio","dióxido de carbono","neônio"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (14, 'D', 'A combustão de petróleo, carvão e gás natural libera grandes quantidades de CO₂, gás que retém calor na atmosfera.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (15, 'Natureza', 'Física', 'Energia elétrica', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Uma lâmpada de 60 W permanece ligada por 5 horas. A energia elétrica consumida nesse período é de:', null, '["0,03 kWh","0,12 kWh","0,30 kWh","3,0 kWh","12 kWh"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (15, 'C', 'Energia = potência × tempo = 60 W × 5 h = 300 Wh = 0,30 kWh.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (16, 'Natureza', 'Física', 'Queda livre', null, 'Difícil', 'treino', 'Criada para treinamento (ENEM World)', 'Um objeto é abandonado do repouso de uma altura de 5 m. Adotando g = 10 m/s² e desprezando a resistência do ar, a velocidade com que ele atinge o solo é:', null, '["5 m/s","10 m/s","20 m/s","50 m/s","100 m/s"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (16, 'B', 'Pela conservação de energia (ou Torricelli): v² = 2 · g · h = 2 · 10 · 5 = 100, logo v = 10 m/s.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (17, 'Humanas', 'História', 'Revolução Industrial', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'A Revolução Industrial teve início no século XVIII em qual país?', null, '["França","Alemanha","Estados Unidos","Inglaterra","Itália"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (17, 'D', 'A Inglaterra reunia capital, carvão, ferro, mão de obra disponível e mercado consumidor, o que favoreceu a mecanização da produção.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (18, 'Humanas', 'Filosofia', 'Filosofia política', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Em "O Espírito das Leis", o pensador iluminista que defendeu a divisão do poder político em Executivo, Legislativo e Judiciário foi:', null, '["Rousseau","Hobbes","Voltaire","Locke","Montesquieu"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (18, 'E', 'Montesquieu propôs a separação dos poderes como forma de evitar o abuso de autoridade, ideia incorporada a diversas constituições modernas.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (19, 'Humanas', 'História', 'Brasil Império', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'A abolição formal da escravidão no Brasil ocorreu com a Lei Áurea, assinada em:', null, '["1888","1822","1850","1871","1889"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (19, 'A', 'A Lei Áurea foi assinada em 13 de maio de 1888. A Lei Eusébio de Queirós (1850) proibiu o tráfico e a Lei do Ventre Livre é de 1871.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (20, 'Humanas', 'Geografia', 'Fusos horários', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Desconsiderando horário de verão, Brasília está no fuso UTC−3 e Londres, no UTC+0. Quando são 12h em Brasília, em Londres são:', null, '["9h","12h","15h","18h","21h"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (20, 'C', 'Londres está 3 horas à frente de Brasília (UTC+0 contra UTC−3). Logo, 12h em Brasília correspondem a 15h em Londres.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (21, 'Humanas', 'Filosofia', 'Filosofia antiga', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'O método socrático de, por meio de perguntas, conduzir o interlocutor a elaborar o conhecimento por si mesmo é chamado de:', null, '["dúvida metódica","maiêutica","imperativo categórico","materialismo dialético","cogito"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (21, 'B', 'A maiêutica ("arte de partejar") é o método de Sócrates: o diálogo ajuda a "dar à luz" ideias que o interlocutor já tem em si.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (22, 'Humanas', 'Sociologia', 'Émile Durkheim', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Para Durkheim, as maneiras de agir, pensar e sentir exteriores ao indivíduo e dotadas de poder coercitivo constituem:', null, '["mais-valia","ação social","tipo ideal","alienação","fato social"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (22, 'E', 'Fato social é o conceito central do método de Durkheim: normas e costumes que existem independentemente de cada indivíduo e o pressionam a se conformar.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (23, 'Humanas', 'Geografia', 'Urbanização brasileira', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'A rápida urbanização brasileira na segunda metade do século XX esteve associada principalmente a:', null, '["aumento da população rural e queda da industrialização","estagnação da economia e redução das migrações internas","êxodo rural, impulsionado pela industrialização e pela mecanização do campo","fim das migrações do Nordeste para o Sudeste","redução do número de cidades médias e grandes"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (23, 'C', 'A industrialização atraiu trabalhadores para as cidades, enquanto a mecanização reduziu a demanda por mão de obra no campo, intensificando o êxodo rural.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (24, 'Humanas', 'Geografia', 'Biomas brasileiros', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'O bioma brasileiro caracterizado por árvores de troncos retorcidos, solos ácidos e pobres em nutrientes e duas estações bem definidas (seca e chuvosa) é:', null, '["Caatinga","Pampa","Mata Atlântica","Cerrado","Pantanal"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (24, 'D', 'Essas são características típicas do Cerrado, a savana brasileira, com raízes profundas adaptadas à seca e ao fogo.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (25, 'Linguagens', 'Português', 'Funções da linguagem', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'Na frase "Ei, você aí, preste atenção e venha comigo!", predomina a função da linguagem:', null, '["emotiva","conativa","referencial","poética","metalinguística"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (25, 'B', 'A função conativa (ou apelativa) busca agir sobre o receptor, geralmente com imperativo e vocativo, como em "preste atenção" e "venha".')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (26, 'Linguagens', 'Português', 'Figuras de linguagem', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'Em "Seus olhos são dois oceanos profundos", há uma figura de linguagem identificada como:', null, '["ironia","antítese","eufemismo","metáfora","metonímia"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (26, 'D', 'Metáfora é a comparação implícita, sem conectivo: os olhos são identificados diretamente com oceanos.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (27, 'Linguagens', 'Inglês', 'Present perfect continuous', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Na frase "She has been studying English for two years", o tempo verbal expressa:', null, '["ação concluída, sem relação com o presente","ação habitual que já não ocorre","ação iniciada no passado e que ainda continua","ação futura já planejada","ação puramente hipotética"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (27, 'C', 'O present perfect continuous (has/have been + verbo-ing) indica uma ação que começou no passado e continua até o momento presente.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (28, 'Linguagens', 'Literatura', 'Realismo', null, 'Fácil', 'treino', 'Criada para treinamento (ENEM World)', 'O romance "Dom Casmurro", de Machado de Assis, pertence à escola literária conhecida como:', null, '["Romantismo","Realismo","Parnasianismo","Modernismo","Simbolismo"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (28, 'B', 'Dom Casmurro (1899) é uma obra do Realismo brasileiro, marcada pela análise psicológica e pela ironia sobre a sociedade.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (29, 'Linguagens', 'Português', 'Concordância verbal', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Assinale a frase que está de acordo com a norma-padrão quanto à concordância:', null, '["Faz dois anos que me mudei.","Houveram problemas na reunião.","Fazem dois anos que me mudei.","Existe muitos alunos na sala.","Os alunos chegou cedo."]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (29, 'A', 'O verbo "fazer" indicando tempo decorrido é impessoal e fica no singular. "Houveram" e "Existe muitos" erram a concordância; "chegou" deveria ir para o plural.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (30, 'Linguagens', 'Português', 'Crase', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Em qual frase o acento grave indicativo de crase está empregado corretamente?', null, '["Vou à pé para casa.","Cheguei à tempo da aula.","Ele começou à estudar.","Fiz referência à ela.","Entreguei o livro à professora."]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (30, 'E', 'Há crase quando o verbo pede "a" e o substantivo feminino aceita artigo "a": entreguei a + a professora. Não há crase antes de verbos, de pronomes pessoais nem em "a pé" / "a tempo".')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (31, 'Linguagens', 'Português', 'Interpretação de texto', null, 'Média', 'treino', 'Criada para treinamento (ENEM World)', 'Leia: "Nas redes sociais, cada usuário recebe conteúdos escolhidos por algoritmos que priorizam o que já despertou seu interesse. Assim, opiniões diferentes aparecem cada vez menos, e a sensação de que todos pensam como nós se fortalece." A ideia central do texto é que os algoritmos:', null, '["ampliam a diversidade de opiniões a que o usuário tem acesso","impedem os usuários de publicarem conteúdo","não têm influência sobre o que é exibido","reduzem o contato com ideias divergentes ao personalizarem o conteúdo","servem apenas para organizar as postagens por data"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (31, 'D', 'O texto afirma que a personalização por interesse faz opiniões diferentes aparecerem menos, reforçando a ilusão de consenso: os algoritmos reduzem o contato com ideias divergentes.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
insert into public.questions (id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
values (32, 'Linguagens', 'Literatura', 'Modernismo — Segunda geração', null, 'Difícil', 'treino', 'Criada para treinamento (ENEM World)', 'Em "Vidas Secas", de Graciliano Ramos, a narrativa tem como foco principal:', null, '["a corte portuguesa instalada no Rio de Janeiro","a vida de uma família de retirantes castigada pela seca e pela exclusão social no sertão nordestino","o cotidiano de uma jovem da elite carioca do século XIX","a imigração italiana nas fazendas de café paulistas","a Guerra de Canudos narrada por um jornalista"]'::jsonb, true)
on conflict (id) do update set enunciado = excluded.enunciado, alternativas = excluded.alternativas, fonte = excluded.fonte, tipo = excluded.tipo;
insert into public.question_keys (question_id, resposta, explicacao) values (32, 'B', 'O romance de 1938 acompanha Fabiano, Sinhá Vitória, os dois filhos e a cachorra Baleia, em retrato crítico da miséria e da falta de acesso à palavra e à cidadania.')
on conflict (question_id) do update set resposta = excluded.resposta, explicacao = excluded.explicacao;
select setval(pg_get_serial_sequence('public.questions','id'), (select max(id) from public.questions));
commit;
