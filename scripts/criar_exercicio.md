Nomes, descricao e dados devem estar em pt-br

Definicao da tabela no qual o os movimentos de articulacao, porcao musuclar e movimento serão inseridos.
CREATE TABLE `exercise_amm` (
  `id` int NOT NULL AUTO_INCREMENT,
  `exercise_id` int NOT NULL,
  `amm_id` int unsigned NOT NULL,
  `role` enum('stabilizer','eccentric','concentric') DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_exercise_amm_role` (`exercise_id`,`amm_id`,`role`),
  KEY `exercise_amm_ibfk_2` (`amm_id`),
  CONSTRAINT `exercise_amm_ibfk_1` FOREIGN KEY (`exercise_id`) REFERENCES `exercise` (`id`) ON DELETE CASCADE,
  CONSTRAINT `exercise_amm_ibfk_2` FOREIGN KEY (`amm_id`) REFERENCES `articulation_movement_muscle` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=738 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci

Definicao da tabela de exercise

CREATE TABLE `exercise` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `description` text NOT NULL,
  `info_link` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=200 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci

Tablea usada para buscar dados -> full_text contem descricao e nome do exercicio :: structures_text contem um texto com o nome do exercicio, nomes dos musculos articulacoes movimentos
os dados acima sao separados por espaço simples.
CREATE TABLE `exercise_search` (
  `id` int NOT NULL AUTO_INCREMENT,
  `exercise_id` int NOT NULL,
  `full_text` text NOT NULL,
  `structures_text` text,
  PRIMARY KEY (`id`),
  KEY `fk_exercise_search_exercise` (`exercise_id`),
  FULLTEXT KEY `ft_exercise_search` (`full_text`),
  FULLTEXT KEY `idx_structures` (`structures_text`),
  CONSTRAINT `fk_exercise_search_exercise` FOREIGN KEY (`exercise_id`) REFERENCES `exercise` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci

Dados no qual irão ser linkados ao exercise_amm de um novo exercicio
{
"select amm.id, mp.name as muscle, a.name as joint, m.name as movement  from articulation_movement_muscle amm\njoin muscle_portion mp on mp.id = amm.muscle_portion_id \njoin movements m on m.id = amm.movement_id \njoin articulations a on a.id = amm.articulation_id": [
	{
		"id" : 1,
		"name" : "Porção Superior (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 176,
		"name" : "Porção Superior (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 2,
		"name" : "Porção Superior (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Adução"
	},
	{
		"id" : 3,
		"name" : "Porção Superior (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Rotação Medial (Rotação Interna)"
	},
	{
		"id" : 183,
		"name" : "Porção Medial (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 6,
		"name" : "Porção Medial (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 4,
		"name" : "Porção Medial (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Adução"
	},
	{
		"id" : 5,
		"name" : "Porção Medial (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Rotação Medial (Rotação Interna)"
	},
	{
		"id" : 184,
		"name" : "Porção Inferior (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 9,
		"name" : "Porção Inferior (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 7,
		"name" : "Porção Inferior (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Adução"
	},
	{
		"id" : 8,
		"name" : "Porção Inferior (Maior)",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Rotação Medial (Rotação Interna)"
	},
	{
		"id" : 185,
		"name" : "Menor",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 186,
		"name" : "Menor",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 10,
		"name" : "Menor",
		"name" : "Escapulotorácica",
		"name" : "Abdução (Protração)"
	},
	{
		"id" : 11,
		"name" : "Menor",
		"name" : "Escapulotorácica",
		"name" : "Depressão"
	},
	{
		"id" : 12,
		"name" : "Menor",
		"name" : "Escapulotorácica",
		"name" : "Rotação Inferior"
	},
	{
		"id" : 179,
		"name" : "Serrátil Anterior",
		"name" : "Escápula e Clavícula",
		"name" : "Abdução (Protração)"
	},
	{
		"id" : 181,
		"name" : "Serrátil Anterior",
		"name" : "Escápula e Clavícula",
		"name" : "Rotação Superior"
	},
	{
		"id" : 259,
		"name" : "Serrátil Anterior",
		"name" : "Escápula e Clavícula",
		"name" : "Rotação Inferior"
	},
	{
		"id" : 187,
		"name" : "Serrátil Anterior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 188,
		"name" : "Serrátil Anterior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 14,
		"name" : "Serrátil Anterior",
		"name" : "Escapulotorácica",
		"name" : "Abdução (Protração)"
	},
	{
		"id" : 15,
		"name" : "Serrátil Anterior",
		"name" : "Escapulotorácica",
		"name" : "Rotação Superior"
	},
	{
		"id" : 256,
		"name" : "Serrátil Anterior",
		"name" : "Escapulotorácica",
		"name" : "Rotação Inferior"
	},
	{
		"id" : 218,
		"name" : "Serrátil Anterior",
		"name" : "Escapulotorácica",
		"name" : "Flexão"
	},
	{
		"id" : 219,
		"name" : "Serrátil Anterior",
		"name" : "Escapulotorácica",
		"name" : "Extensão"
	},
	{
		"id" : 189,
		"name" : "Subclávio",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 190,
		"name" : "Subclávio",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 16,
		"name" : "Subclávio",
		"name" : "Esternoclavicular",
		"name" : "Depressão"
	},
	{
		"id" : 191,
		"name" : "Grande Dorsal",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 17,
		"name" : "Grande Dorsal",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 18,
		"name" : "Grande Dorsal",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Adução"
	},
	{
		"id" : 255,
		"name" : "Grande Dorsal",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Abdução"
	},
	{
		"id" : 19,
		"name" : "Grande Dorsal",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Rotação Medial (Rotação Interna)"
	},
	{
		"id" : 20,
		"name" : "Grande Dorsal",
		"name" : "Escapulotorácica",
		"name" : "Adução (Retração)"
	},
	{
		"id" : 192,
		"name" : "Serrátil Posterior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 193,
		"name" : "Serrátil Posterior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 21,
		"name" : "Serrátil Posterior",
		"name" : "Escapulotorácica",
		"name" : "Elevação"
	},
	{
		"id" : 194,
		"name" : "Lombar",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 195,
		"name" : "Lombar",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 22,
		"name" : "Lombar",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão"
	},
	{
		"id" : 23,
		"name" : "Lombar",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Extensão"
	},
	{
		"id" : 24,
		"name" : "Lombar",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão Lateral (Abdução)"
	},
	{
		"id" : 25,
		"name" : "Lombar",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Rotação"
	},
	{
		"id" : 254,
		"name" : "Trapézio Superior",
		"name" : "Escápula e Clavícula",
		"name" : "Depressão"
	},
	{
		"id" : 180,
		"name" : "Trapézio Superior",
		"name" : "Escápula e Clavícula",
		"name" : "Elevação"
	},
	{
		"id" : 209,
		"name" : "Trapézio Superior",
		"name" : "Escápula e Clavícula",
		"name" : "Rotação Superior"
	},
	{
		"id" : 196,
		"name" : "Trapézio Superior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 197,
		"name" : "Trapézio Superior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 28,
		"name" : "Trapézio Superior",
		"name" : "Coluna Cervical",
		"name" : "Extensão"
	},
	{
		"id" : 214,
		"name" : "Trapézio Superior",
		"name" : "Esternoclavicular",
		"name" : "Flexão"
	},
	{
		"id" : 215,
		"name" : "Trapézio Superior",
		"name" : "Esternoclavicular",
		"name" : "Extensão"
	},
	{
		"id" : 26,
		"name" : "Trapézio Superior",
		"name" : "Acromioclavicular",
		"name" : "Elevação"
	},
	{
		"id" : 216,
		"name" : "Trapézio Superior",
		"name" : "Acromioclavicular",
		"name" : "Flexão"
	},
	{
		"id" : 217,
		"name" : "Trapézio Superior",
		"name" : "Acromioclavicular",
		"name" : "Extensão"
	},
	{
		"id" : 212,
		"name" : "Trapézio Superior",
		"name" : "Escapulotorácica",
		"name" : "Elevação"
	},
	{
		"id" : 27,
		"name" : "Trapézio Superior",
		"name" : "Escapulotorácica",
		"name" : "Rotação Superior"
	},
	{
		"id" : 29,
		"name" : "Trapézio Médio",
		"name" : "Escápula e Clavícula",
		"name" : "Adução (Retração)"
	},
	{
		"id" : 30,
		"name" : "Trapézio Médio",
		"name" : "Escápula e Clavícula",
		"name" : "Rotação Superior"
	},
	{
		"id" : 198,
		"name" : "Trapézio Médio",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 199,
		"name" : "Trapézio Médio",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 31,
		"name" : "Trapézio Inferior",
		"name" : "Escápula e Clavícula",
		"name" : "Adução (Retração)"
	},
	{
		"id" : 32,
		"name" : "Trapézio Inferior",
		"name" : "Escápula e Clavícula",
		"name" : "Depressão"
	},
	{
		"id" : 33,
		"name" : "Trapézio Inferior",
		"name" : "Escápula e Clavícula",
		"name" : "Rotação Superior"
	},
	{
		"id" : 200,
		"name" : "Trapézio Inferior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 201,
		"name" : "Trapézio Inferior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 210,
		"name" : "Romboide Menor",
		"name" : "Escápula e Clavícula",
		"name" : "Adução (Retração)"
	},
	{
		"id" : 202,
		"name" : "Romboide Menor",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 203,
		"name" : "Romboide Menor",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 34,
		"name" : "Romboide Menor",
		"name" : "Escapulotorácica",
		"name" : "Adução (Retração)"
	},
	{
		"id" : 35,
		"name" : "Romboide Menor",
		"name" : "Escapulotorácica",
		"name" : "Rotação Inferior"
	},
	{
		"id" : 178,
		"name" : "Romboide Maior",
		"name" : "Escápula e Clavícula",
		"name" : "Adução (Retração)"
	},
	{
		"id" : 182,
		"name" : "Romboide Maior",
		"name" : "Escápula e Clavícula",
		"name" : "Rotação Inferior"
	},
	{
		"id" : 204,
		"name" : "Romboide Maior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 205,
		"name" : "Romboide Maior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 36,
		"name" : "Romboide Maior",
		"name" : "Escapulotorácica",
		"name" : "Adução (Retração)"
	},
	{
		"id" : 37,
		"name" : "Romboide Maior",
		"name" : "Escapulotorácica",
		"name" : "Rotação Inferior"
	},
	{
		"id" : 208,
		"name" : "Levantador da Escápula",
		"name" : "Escápula e Clavícula",
		"name" : "Elevação"
	},
	{
		"id" : 206,
		"name" : "Levantador da Escápula",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 207,
		"name" : "Levantador da Escápula",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 40,
		"name" : "Levantador da Escápula",
		"name" : "Coluna Cervical",
		"name" : "Flexão Lateral (Abdução)"
	},
	{
		"id" : 38,
		"name" : "Levantador da Escápula",
		"name" : "Acromioclavicular",
		"name" : "Elevação"
	},
	{
		"id" : 213,
		"name" : "Levantador da Escápula",
		"name" : "Escapulotorácica",
		"name" : "Elevação"
	},
	{
		"id" : 39,
		"name" : "Levantador da Escápula",
		"name" : "Escapulotorácica",
		"name" : "Rotação Inferior"
	},
	{
		"id" : 50,
		"name" : "Cabeça Longa",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 258,
		"name" : "Cabeça Longa",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 48,
		"name" : "Cabeça Longa",
		"name" : "Cotovelo",
		"name" : "Flexão"
	},
	{
		"id" : 220,
		"name" : "Cabeça Longa",
		"name" : "Cotovelo",
		"name" : "Extensão"
	},
	{
		"id" : 247,
		"name" : "Cabeça Longa",
		"name" : "Antebraço (Rádio-ulnar)",
		"name" : "Pronação"
	},
	{
		"id" : 49,
		"name" : "Cabeça Longa",
		"name" : "Antebraço (Rádio-ulnar)",
		"name" : "Supinação"
	},
	{
		"id" : 51,
		"name" : "Cabeça Curta",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 221,
		"name" : "Cabeça Curta",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 52,
		"name" : "Cabeça Curta",
		"name" : "Cotovelo",
		"name" : "Flexão"
	},
	{
		"id" : 240,
		"name" : "Cabeça Curta",
		"name" : "Cotovelo",
		"name" : "Extensão"
	},
	{
		"id" : 248,
		"name" : "Cabeça Curta",
		"name" : "Antebraço (Rádio-ulnar)",
		"name" : "Pronação"
	},
	{
		"id" : 53,
		"name" : "Cabeça Curta",
		"name" : "Antebraço (Rádio-ulnar)",
		"name" : "Supinação"
	},
	{
		"id" : 54,
		"name" : "Braquial",
		"name" : "Cotovelo",
		"name" : "Flexão"
	},
	{
		"id" : 241,
		"name" : "Braquial",
		"name" : "Cotovelo",
		"name" : "Extensão"
	},
	{
		"id" : 55,
		"name" : "Cabeça Longa",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 222,
		"name" : "Cabeça Longa",
		"name" : "Cotovelo",
		"name" : "Flexão"
	},
	{
		"id" : 56,
		"name" : "Cabeça Longa",
		"name" : "Cotovelo",
		"name" : "Extensão"
	},
	{
		"id" : 177,
		"name" : "Cabeça Medial",
		"name" : "Cotovelo",
		"name" : "Flexão"
	},
	{
		"id" : 57,
		"name" : "Cabeça Medial",
		"name" : "Cotovelo",
		"name" : "Extensão"
	},
	{
		"id" : 225,
		"name" : "Cabeça Lateral",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 226,
		"name" : "Cabeça Lateral",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Extensão"
	},
	{
		"id" : 211,
		"name" : "Cabeça Lateral",
		"name" : "Cotovelo",
		"name" : "Flexão"
	},
	{
		"id" : 58,
		"name" : "Cabeça Lateral",
		"name" : "Cotovelo",
		"name" : "Extensão"
	},
	{
		"id" : 60,
		"name" : "Pronador Redondo",
		"name" : "Cotovelo",
		"name" : "Flexão"
	},
	{
		"id" : 59,
		"name" : "Pronador Redondo",
		"name" : "Antebraço (Rádio-ulnar)",
		"name" : "Pronação"
	},
	{
		"id" : 64,
		"name" : "Flexor Radial do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Flexão"
	},
	{
		"id" : 263,
		"name" : "Flexor Radial do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Extensão"
	},
	{
		"id" : 61,
		"name" : "Flexor Radial do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Abdução (Desvio Radial)"
	},
	{
		"id" : 65,
		"name" : "Flexor Ulnar do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Flexão"
	},
	{
		"id" : 264,
		"name" : "Flexor Ulnar do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Extensão"
	},
	{
		"id" : 63,
		"name" : "Flexor Ulnar do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Adução (Desvio Ulnar)"
	},
	{
		"id" : 66,
		"name" : "Palmar Longo",
		"name" : "Punho e Intercarpais",
		"name" : "Flexão"
	},
	{
		"id" : 265,
		"name" : "Palmar Longo",
		"name" : "Punho e Intercarpais",
		"name" : "Extensão"
	},
	{
		"id" : 77,
		"name" : "Médio",
		"name" : "Quadril",
		"name" : "Abdução"
	},
	{
		"id" : 78,
		"name" : "Mínimo",
		"name" : "Quadril",
		"name" : "Abdução"
	},
	{
		"id" : 267,
		"name" : "Máximo",
		"name" : "Quadril",
		"name" : "Flexão"
	},
	{
		"id" : 79,
		"name" : "Máximo",
		"name" : "Quadril",
		"name" : "Extensão"
	},
	{
		"id" : 80,
		"name" : "Máximo",
		"name" : "Quadril",
		"name" : "Rotação Lateral (Rotação Externa)"
	},
	{
		"id" : 88,
		"name" : "Transverso do Abdome",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão"
	},
	{
		"id" : 87,
		"name" : "Transverso do Abdome",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Rotação"
	},
	{
		"id" : 268,
		"name" : "Transverso do Abdome",
		"name" : "Pelve",
		"name" : "Inclinação Posterior"
	},
	{
		"id" : 81,
		"name" : "Multífido",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Extensão"
	},
	{
		"id" : 82,
		"name" : "Multífido",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão Lateral (Abdução)"
	},
	{
		"id" : 83,
		"name" : "Multífido",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Rotação"
	},
	{
		"id" : 269,
		"name" : "Multífido",
		"name" : "Pelve",
		"name" : "Inclinação Posterior"
	},
	{
		"id" : 84,
		"name" : "Oblíquos Internos",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão"
	},
	{
		"id" : 86,
		"name" : "Oblíquos Internos",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão Lateral (Abdução)"
	},
	{
		"id" : 85,
		"name" : "Oblíquos Internos",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Rotação"
	},
	{
		"id" : 270,
		"name" : "Oblíquos Internos",
		"name" : "Pelve",
		"name" : "Inclinação Posterior"
	},
	{
		"id" : 89,
		"name" : "Oblíquos Externos",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão"
	},
	{
		"id" : 91,
		"name" : "Oblíquos Externos",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão Lateral (Abdução)"
	},
	{
		"id" : 90,
		"name" : "Oblíquos Externos",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Rotação"
	},
	{
		"id" : 271,
		"name" : "Oblíquos Externos",
		"name" : "Pelve",
		"name" : "Inclinação Posterior"
	},
	{
		"id" : 92,
		"name" : "Reto do Abdome",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão"
	},
	{
		"id" : 260,
		"name" : "Reto do Abdome",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Extensão"
	},
	{
		"id" : 272,
		"name" : "Reto do Abdome",
		"name" : "Pelve",
		"name" : "Inclinação Posterior"
	},
	{
		"id" : 239,
		"name" : "Eretores da Espinha",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão"
	},
	{
		"id" : 93,
		"name" : "Eretores da Espinha",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Extensão"
	},
	{
		"id" : 94,
		"name" : "Eretores da Espinha",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Flexão Lateral (Abdução)"
	},
	{
		"id" : 95,
		"name" : "Eretores da Espinha",
		"name" : "Coluna Torácica e Lombar",
		"name" : "Rotação"
	},
	{
		"id" : 99,
		"name" : "Bíceps Femoral",
		"name" : "Quadril",
		"name" : "Extensão"
	},
	{
		"id" : 101,
		"name" : "Bíceps Femoral",
		"name" : "Quadril",
		"name" : "Rotação Lateral (Rotação Externa)"
	},
	{
		"id" : 100,
		"name" : "Bíceps Femoral",
		"name" : "Joelho",
		"name" : "Flexão"
	},
	{
		"id" : 249,
		"name" : "Bíceps Femoral",
		"name" : "Joelho",
		"name" : "Extensão"
	},
	{
		"id" : 104,
		"name" : "Semitendíneo",
		"name" : "Quadril",
		"name" : "Extensão"
	},
	{
		"id" : 102,
		"name" : "Semitendíneo",
		"name" : "Quadril",
		"name" : "Rotação Medial (Rotação Interna)"
	},
	{
		"id" : 103,
		"name" : "Semitendíneo",
		"name" : "Joelho",
		"name" : "Flexão"
	},
	{
		"id" : 250,
		"name" : "Semitendíneo",
		"name" : "Joelho",
		"name" : "Extensão"
	},
	{
		"id" : 105,
		"name" : "Semimembranáceo",
		"name" : "Quadril",
		"name" : "Extensão"
	},
	{
		"id" : 107,
		"name" : "Semimembranáceo",
		"name" : "Quadril",
		"name" : "Rotação Medial (Rotação Interna)"
	},
	{
		"id" : 106,
		"name" : "Semimembranáceo",
		"name" : "Joelho",
		"name" : "Flexão"
	},
	{
		"id" : 251,
		"name" : "Semimembranáceo",
		"name" : "Joelho",
		"name" : "Extensão"
	},
	{
		"id" : 108,
		"name" : "Vasto Lateral",
		"name" : "Joelho",
		"name" : "Extensão"
	},
	{
		"id" : 109,
		"name" : "Vasto Medial",
		"name" : "Joelho",
		"name" : "Extensão"
	},
	{
		"id" : 110,
		"name" : "Vasto Intermédio",
		"name" : "Joelho",
		"name" : "Extensão"
	},
	{
		"id" : 112,
		"name" : "Reto Femoral",
		"name" : "Quadril",
		"name" : "Flexão"
	},
	{
		"id" : 252,
		"name" : "Reto Femoral",
		"name" : "Joelho",
		"name" : "Flexão"
	},
	{
		"id" : 111,
		"name" : "Reto Femoral",
		"name" : "Joelho",
		"name" : "Extensão"
	},
	{
		"id" : 123,
		"name" : "Gastrocnêmio",
		"name" : "Joelho",
		"name" : "Flexão"
	},
	{
		"id" : 121,
		"name" : "Gastrocnêmio",
		"name" : "Tornozelo",
		"name" : "Flexão Plantar"
	},
	{
		"id" : 244,
		"name" : "Gastrocnêmio",
		"name" : "Tornozelo",
		"name" : "Dorsiflexão"
	},
	{
		"id" : 124,
		"name" : "Sóleo",
		"name" : "Tornozelo",
		"name" : "Flexão Plantar"
	},
	{
		"id" : 245,
		"name" : "Sóleo",
		"name" : "Tornozelo",
		"name" : "Dorsiflexão"
	},
	{
		"id" : 126,
		"name" : "Anterior",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 130,
		"name" : "Médio",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão"
	},
	{
		"id" : 127,
		"name" : "Médio",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Abdução"
	},
	{
		"id" : 132,
		"name" : "Médio",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Rotação Lateral (Rotação Externa)"
	},
	{
		"id" : 131,
		"name" : "Médio",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Flexão Transversa"
	},
	{
		"id" : 137,
		"name" : "Esternocleidomastoideo",
		"name" : "Pescoço (Atlanto-occipital e Atlantoaxial)",
		"name" : "Flexão"
	},
	{
		"id" : 139,
		"name" : "Esternocleidomastoideo",
		"name" : "Pescoço (Atlanto-occipital e Atlantoaxial)",
		"name" : "Flexão Lateral (Abdução)"
	},
	{
		"id" : 138,
		"name" : "Esternocleidomastoideo",
		"name" : "Pescoço (Atlanto-occipital e Atlantoaxial)",
		"name" : "Rotação"
	},
	{
		"id" : 140,
		"name" : "Esplênio",
		"name" : "Pescoço (Atlanto-occipital e Atlantoaxial)",
		"name" : "Extensão"
	},
	{
		"id" : 141,
		"name" : "Esplênio",
		"name" : "Pescoço (Atlanto-occipital e Atlantoaxial)",
		"name" : "Flexão Lateral (Abdução)"
	},
	{
		"id" : 142,
		"name" : "Esplênio",
		"name" : "Pescoço (Atlanto-occipital e Atlantoaxial)",
		"name" : "Rotação"
	},
	{
		"id" : 113,
		"name" : "Tensor da Fáscia Lata",
		"name" : "Quadril",
		"name" : "Flexão"
	},
	{
		"id" : 114,
		"name" : "Tensor da Fáscia Lata",
		"name" : "Quadril",
		"name" : "Abdução"
	},
	{
		"id" : 115,
		"name" : "Sartório",
		"name" : "Quadril",
		"name" : "Flexão"
	},
	{
		"id" : 116,
		"name" : "Sartório",
		"name" : "Joelho",
		"name" : "Flexão"
	},
	{
		"id" : 41,
		"name" : "Supraespinhal",
		"name" : "Ombro (Glenoumeral)",
		"name" : "Adução (Horizontal)"
	},
	{
		"id" : 67,
		"name" : "Extensor Radial Longo do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Flexão"
	},
	{
		"id" : 68,
		"name" : "Extensor Radial Longo do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Abdução (Desvio Radial)"
	},
	{
		"id" : 69,
		"name" : "Extensor Radial Curto do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Flexão"
	},
	{
		"id" : 70,
		"name" : "Extensor Radial Curto do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Abdução (Desvio Radial)"
	},
	{
		"id" : 71,
		"name" : "Extensor Ulnar do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Extensão"
	},
	{
		"id" : 72,
		"name" : "Extensor Ulnar do Carpo",
		"name" : "Punho e Intercarpais",
		"name" : "Adução (Desvio Ulnar)"
	},
	{
		"id" : 144,
		"name" : "Adutor Longo",
		"name" : "Quadril",
		"name" : "Flexão"
	},
	{
		"id" : 143,
		"name" : "Adutor Longo",
		"name" : "Quadril",
		"name" : "Adução"
	},
	{
		"id" : 145,
		"name" : "Adutor Longo",
		"name" : "Quadril",
		"name" : "Rotação Medial (Rotação Interna)"
	},
	{
		"id" : 147,
		"name" : "Adutor Curto",
		"name" : "Quadril",
		"name" : "Flexão"
	},
	{
		"id" : 146,
		"name" : "Adutor Curto",
		"name" : "Quadril",
		"name" : "Adução"
	},
	{
		"id" : 148,
		"name" : "Adutor Curto",
		"name" : "Quadril",
		"name" : "Rotação Medial (Rotação Interna)"
	},
	{
		"id" : 151,
		"name" : "Adutor Magno",
		"name" : "Quadril",
		"name" : "Flexão"
	},
	{
		"id" : 150,
		"name" : "Adutor Magno",
		"name" : "Quadril",
		"name" : "Extensão"
	},
	{
		"id" : 149,
		"name" : "Adutor Magno",
		"name" : "Quadril",
		"name" : "Adução"
	},
	{
		"id" : 152,
		"name" : "Adutor Magno",
		"name" : "Quadril",
		"name" : "Rotação Medial (Rotação Interna)"
	}
]}
