	/* ---------- names that fit the country ----------
	   Every invented man (player, youngster, coach, national manager) is named from his own country's list:
	   ordinary, common surnames and first names, none of them a famous footballer's. Countries that share a
	   language share most of a list (Spanish for Spain and Latin America, Portuguese for Portugal and Brazil,
	   English for the home nations, Australia and the United States), each with some names of its own.
	   The name is picked by a hash of the man's hidden key (pl.seedName: the name the old single list gave him),
	   never by a random draw, so squads, ratings and matches come out exactly as before; only the name differs. */
	const NAME_LANG = {
		en: {
			first: [ "James", "John", "Thomas", "Daniel", "Michael", "David", "Matthew", "Luke", "Ryan", "Adam", "Ben", "Callum", "Connor", "Harry", "Jack", "Jamie", "Joe", "Josh", "Lewis", "Mark", "Nathan", "Oliver", "Paul", "Peter", "Sam", "Scott", "Tom", "George", "Alfie", "Owen", "Max", "Ethan", "Charlie", "Dean", "Craig", "Gary", "Steven", "Robert", "Andrew", "Chris" ],
			sur: [ "Smith", "Taylor", "Brown", "Wilson", "Johnson", "Wright", "Walker", "Robinson", "Thompson", "White", "Green", "Hall", "Wood", "Harris", "Clarke", "Jackson", "Turner", "Hill", "Cooper", "Ward", "Morris", "Moore", "Baker", "Harrison", "Allen", "Mitchell", "Young", "Bennett", "Carter", "Shaw" ]
		},
		es: {
			first: [ "Alejandro", "Pablo", "Daniel", "Javier", "Sergio", "Carlos", "David", "Adrián", "Álvaro", "Diego", "Mario", "Iván", "Rubén", "Jorge", "Raúl", "Marcos", "Hugo", "Manuel", "Antonio", "Fernando", "Miguel", "Luis", "Óscar", "Andrés", "Rafael", "Víctor", "Alberto", "Gonzalo", "Nicolás", "Tomás" ],
			sur: [ "García", "Fernández", "González", "Rodríguez", "López", "Martínez", "Sánchez", "Pérez", "Gómez", "Martín", "Jiménez", "Ruiz", "Hernández", "Díaz", "Moreno", "Álvarez", "Muñoz", "Romero", "Alonso", "Gutiérrez", "Navarro", "Torres", "Domínguez", "Vázquez", "Gil", "Serrano", "Blanco", "Molina", "Morales", "Ortega", "Delgado", "Castro", "Ortiz", "Rubio", "Marín", "Sanz", "Medina", "Garrido", "Castillo", "Santos", "Lozano", "Guerrero", "Cano", "Prieto", "Méndez", "Calvo", "Cruz", "Gallego", "León", "Herrera", "Peña", "Flores", "Cabrera", "Campos", "Vega", "Fuentes", "Reyes", "Aguilar", "Mora", "Vargas" ]
		},
		pt: {
			first: [ "João", "Pedro", "Tiago", "Rui", "Diogo", "Bruno", "André", "Ricardo", "Nuno", "Miguel", "Gonçalo", "Rafael", "Hugo", "Luís", "Filipe", "Paulo", "Duarte", "Vasco", "Fábio", "Rodrigo", "Gabriel", "Lucas" ],
			sur: [ "Silva", "Santos", "Ferreira", "Pereira", "Oliveira", "Costa", "Rodrigues", "Martins", "Sousa", "Fernandes", "Gonçalves", "Gomes", "Lopes", "Marques", "Alves", "Almeida", "Ribeiro", "Pinto", "Carvalho", "Teixeira", "Moreira", "Correia", "Mendes", "Nunes", "Soares", "Vieira", "Monteiro", "Cardoso", "Rocha", "Neves", "Coelho", "Cunha", "Pires", "Reis", "Matos", "Fonseca", "Barros", "Duarte", "Freitas", "Azevedo", "Tavares", "Machado" ]
		},
		fr: {
			first: [ "Lucas", "Hugo", "Théo", "Nathan", "Louis", "Maxime", "Thomas", "Antoine", "Julien", "Nicolas", "Alexandre", "Romain", "Clément", "Quentin", "Mathieu", "Baptiste", "Pierre", "Florian", "Adrien", "Benoît", "Guillaume", "Olivier", "Yann", "Sébastien", "Bastien", "Loïc" ],
			sur: [ "Martin", "Bernard", "Dubois", "Durand", "Leroy", "Moreau", "Simon", "Laurent", "Lefebvre", "Michel", "Bertrand", "Roux", "Vincent", "Fournier", "Morel", "Girard", "Mercier", "Dupont", "Lambert", "Bonnet", "François", "Legrand", "Garnier", "Faure", "Rousseau", "Guérin", "Perrin", "Morin", "Gauthier", "Dumont", "Fontaine", "Chevalier", "Robin", "Masson", "Boyer", "Denis", "Lemaire", "Duval", "Joly", "Roche", "Meunier", "Marchand", "Dufour", "Blanchard", "Barbier", "Brun", "Leclerc", "Renard" ]
		}
	};
	// Each country: its language's list (if any) and names of its own. first: given names (shown as an initial for
	// players, in full for coaches and managers).
	const NAME_NAT = {
		ENG: { lang: "en", sur: [ "Lee", "King", "Parker", "Bailey", "Chapman", "Webb", "Fletcher", "Holmes", "Lane", "Barker", "Dixon", "Ellis", "Pearce", "Reed", "Saunders", "Stone", "Whitaker", "Yates", "Marsh", "Pike", "Hale", "Mercer", "Lowe", "Farrow", "Fenwick", "Haines", "Dunmore" ] },
		SCO: { lang: "en", first: [ "Alistair", "Ewan", "Fraser", "Gregor", "Iain", "Ross", "Euan", "Hamish", "Angus", "Callum", "Kenny", "Stuart" ], only: true,
			sur: [ "Campbell", "Stewart", "MacDonald", "Robertson", "Murray", "Ross", "Paterson", "Fraser", "McLean", "Sinclair", "Ferguson", "Henderson", "Kerr", "Graham", "Reid", "Gordon", "Cameron", "Duncan", "Munro", "McKay", "Hamilton", "Drummond", "Buchanan", "Lindsay", "Wallace", "Crawford", "McIntyre", "Baird", "Thomson", "Anderson", "Scott", "Mackenzie" ] },
		WAL: { lang: "en", first: [ "Rhys", "Dafydd", "Owain", "Iwan", "Gethin", "Aled", "Huw", "Emyr", "Dylan", "Gareth", "Ieuan", "Rhodri" ], only: true,
			sur: [ "Jones", "Davies", "Williams", "Evans", "Thomas", "Roberts", "Hughes", "Lewis", "Morgan", "Griffiths", "Price", "Rees", "Jenkins", "Owen", "Lloyd", "Powell", "Pritchard", "Bowen", "Parry", "Vaughan", "Howells", "Prosser", "Pugh", "Llewellyn", "Watkins", "Probert", "Edwards", "Phillips" ] },
		IRL: { first: [ "Sean", "Cian", "Conor", "Darragh", "Eoin", "Ciaran", "Niall", "Padraig", "Ronan", "Shane", "Declan", "Aidan", "Brendan", "Colm", "Fionn", "Liam", "Patrick", "Kevin", "Dara", "Rory" ],
			sur: [ "Murphy", "Kelly", "O'Brien", "Byrne", "Ryan", "O'Sullivan", "Walsh", "O'Connor", "McCarthy", "Doyle", "Quinn", "Brennan", "Gallagher", "Kennedy", "Lynch", "Daly", "Nolan", "Dunne", "Brady", "Kavanagh", "Fitzgerald", "Hogan", "Moran", "Cullen", "Healy", "Power", "Flynn", "Duffy" ] },
		ESP: { lang: "es", sur: [ "Iglesias", "Ibáñez", "Ferrer", "Puig", "Vila", "Etxeberria", "Arrieta", "Soler", "Pascual", "Lorenzo", "Hidalgo", "Montero", "Ibarra", "Castell" ] },
		ARG: { lang: "es", first: [ "Matías", "Facundo", "Agustín", "Lautaro", "Franco", "Santiago", "Joaquín", "Emiliano" ],
			sur: [ "Acosta", "Benítez", "Sosa", "Ledesma", "Paz", "Quiroga", "Ojeda", "Villalba", "Romano", "Ferrari", "Bianchi", "Gallo", "Bruno", "Godoy", "Ponce", "Correa" ] },
		URU: { lang: "es", first: [ "Matías", "Facundo", "Agustín", "Rodrigo", "Gastón", "Maximiliano" ],
			sur: [ "Pereira", "Silva", "Techera", "Olivera", "Sosa", "Núñez", "Viera", "Acosta", "Cardozo", "Píriz", "Bentancor", "Sequeira", "De León" ] },
		COL: { lang: "es", first: [ "Juan", "Andrés", "Camilo", "Sebastián", "Julián", "Felipe" ],
			sur: [ "Restrepo", "Gaviria", "Jaramillo", "Cárdenas", "Mosquera", "Murillo", "Arango", "Mejía", "Zapata", "Rentería", "Palacios", "Quintero", "Montoya", "Londoño" ] },
		CHI: { lang: "es", first: [ "Felipe", "Matías", "Cristóbal", "Benjamín", "Ignacio", "Vicente" ],
			sur: [ "Rojas", "Contreras", "Sepúlveda", "Araya", "Valenzuela", "Tapia", "Espinoza", "Saavedra", "Henríquez", "Carrasco", "Soto", "Pizarro", "Bustos", "Riquelme" ] },
		MEX: { lang: "es", first: [ "Juan", "José", "Jesús", "Héctor", "Edson", "Uriel", "Erick", "Alan", "Efraín", "Jaime" ],
			sur: [ "Ramírez", "Mendoza", "Chávez", "Salazar", "Rangel", "Ruvalcaba", "Zúñiga", "Cervantes", "Ibarra", "Orozco", "Villanueva", "Espinosa", "Rosales", "Lara", "Robles" ] },
		POR: { lang: "pt", sur: [ "Valente", "Raposo", "Leite", "Magalhães", "Brito", "Loureiro", "Sequeira", "Antunes", "Simões", "Morais", "Batista", "Campos" ] },
		BRA: { lang: "pt", first: [ "Matheus", "Guilherme", "Igor", "Wellington", "Everton", "Anderson", "Douglas", "Wesley", "Vinícius", "Felipe", "Leandro", "Thiago", "Caio", "Renan", "Gustavo", "Mateus" ],
			sur: [ "Lima", "Araújo", "Barbosa", "Nascimento", "Moura", "Cavalcanti", "Castro", "Dias", "Andrade", "Farias", "Brandão", "Siqueira", "Xavier", "Bezerra", "Guimarães", "Rezende", "Batista" ] },
		FRA: { lang: "fr", sur: [ "Traoré", "Diallo", "Camara", "Benali", "Haddad", "Nguyen" ] },
		BEL: { first: [ "Arne", "Jens", "Wout", "Pieter", "Bram", "Tom", "Kevin", "Nicolas", "Thomas", "Maxime", "Lucas", "Jonas", "Senne", "Ruben", "Stijn", "Simon", "Julien", "Arthur", "Louis", "Mathias" ],
			sur: [ "Peeters", "Janssens", "Maes", "Jacobs", "Willems", "Claes", "Goossens", "Wouters", "De Smet", "Dubois", "Lambert", "Dupont", "Hermans", "Aerts", "Vermeulen", "Pauwels", "Michiels", "Leclercq", "Lemaire", "Declercq", "Verhoeven", "Coppens", "Segers", "Van Damme", "Cools", "Renard", "Martens", "Van Acker" ] },
		NED: { first: [ "Daan", "Sem", "Lars", "Bram", "Thijs", "Jesse", "Stijn", "Ruben", "Niels", "Jeroen", "Sander", "Bas", "Joost", "Wouter", "Tim", "Rick", "Koen", "Jasper", "Pim", "Teun", "Luuk", "Jelle", "Sven" ],
			sur: [ "Jansen", "de Vries", "van den Berg", "Bakker", "Janssen", "Visser", "Smit", "Meijer", "Mulder", "de Groot", "Bos", "Vos", "Hendriks", "van Leeuwen", "Dekker", "Brouwer", "de Wit", "Dijkstra", "Smits", "de Graaf", "van der Meer", "van der Linden", "Kok", "de Haan", "van den Heuvel", "van der Veen", "van den Broek", "de Bruijn", "Schouten", "van Beek", "van Vliet", "Hoekstra", "Maas", "Koster", "van Dam", "Prins", "Blom", "Huisman", "de Lange", "Kuipers", "Postma" ] },
		GER: { first: [ "Lukas", "Leon", "Felix", "Jonas", "Maximilian", "Paul", "Niklas", "Tim", "Jan", "Julian", "Moritz", "Florian", "Tobias", "Philipp", "Sebastian", "Fabian", "Dominik", "Marcel", "Stefan", "Matthias", "Christian", "Benedikt", "Lennart", "Kai", "Timo", "Jannik" ],
			sur: [ "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann", "Schäfer", "Koch", "Bauer", "Richter", "Klein", "Wolf", "Schröder", "Neumann", "Schwarz", "Zimmermann", "Braun", "Krüger", "Hartmann", "Lange", "Werner", "Krause", "Lehmann", "Schulze", "Maier", "Köhler", "Herrmann", "Walter", "Huber", "Kaiser", "Fuchs", "Peters", "Scholz", "Möller", "Jung", "Hahn", "Vogel", "Keller", "Berger", "Winkler", "Roth", "Beck", "Lorenz", "Baumann", "Franke", "Albrecht", "Schuster", "Ludwig", "Böhm", "Winter", "Vogt", "Stein", "Jäger", "Sommer", "Brandt", "Haas" ] },
		ITA: { first: [ "Luca", "Marco", "Matteo", "Alessandro", "Andrea", "Davide", "Simone", "Federico", "Lorenzo", "Francesco", "Gabriele", "Riccardo", "Stefano", "Giuseppe", "Antonio", "Nicola", "Paolo", "Fabio", "Daniele", "Tommaso", "Giacomo", "Leonardo", "Emanuele", "Roberto", "Michele", "Edoardo" ],
			sur: [ "Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo", "Ricci", "Marino", "Greco", "Bruno", "Gallo", "De Luca", "Mancini", "Costa", "Giordano", "Rizzo", "Lombardi", "Moretti", "Barbieri", "Fontana", "Santoro", "Mariani", "Rinaldi", "Caruso", "Ferrara", "Galli", "Martini", "Leone", "Longo", "Gentile", "Martinelli", "Vitale", "Serra", "Coppola", "De Santis", "D'Angelo", "Marchetti", "Parisi", "Ferraro", "Ferri", "Fabbri", "Marini", "Grasso", "Valentini", "Sala", "Gatti", "Palumbo", "Sanna", "Farina", "Monti", "Cattaneo", "Morelli", "Amato", "Silvestri", "Testa", "Carbone", "Benedetti", "Barone", "Guerra", "Palmieri", "Bernardi", "Fiore" ] },
		CRO: { first: [ "Ivan", "Marko", "Josip", "Ante", "Mateo", "Filip", "Petar", "Domagoj", "Nikola", "Tomislav", "Matej", "Karlo", "Dario", "Mario", "Stipe", "Duje", "Bruno", "Mislav", "Lovro", "Borna" ],
			sur: [ "Horvat", "Kovačević", "Babić", "Marić", "Jurić", "Novak", "Knežević", "Vuković", "Marković", "Petrović", "Matić", "Tomić", "Pavlović", "Kovač", "Božić", "Blažević", "Grgić", "Pavić", "Radić", "Perić", "Lovrić", "Vidović", "Popović", "Bošnjak", "Jukić", "Barišić", "Brkić", "Mikulić", "Galić", "Klarić", "Rukavina", "Šimunović" ] },
		SRB: { first: [ "Nikola", "Marko", "Stefan", "Luka", "Aleksandar", "Miloš", "Lazar", "Nemanja", "Filip", "Uroš", "Vuk", "Dušan", "Strahinja", "Andrija", "Veljko", "Ognjen", "Bogdan", "Mihailo", "Đorđe", "Petar", "Srđan" ],
			sur: [ "Jovanović", "Petrović", "Nikolić", "Marković", "Đorđević", "Stojanović", "Ilić", "Pavlović", "Milošević", "Popović", "Đukić", "Lazić", "Živković", "Todorović", "Ristić", "Savić", "Simić", "Kovačević", "Milić", "Marić", "Tomić", "Radovanović", "Lukić", "Vasić", "Obradović", "Stevanović", "Janković", "Bogdanović", "Milovanović", "Radić", "Babić", "Mladenović" ] },
		DEN: { first: [ "Mads", "Rasmus", "Mikkel", "Jonas", "Frederik", "Emil", "Oliver", "Magnus", "Mathias", "Kasper", "Andreas", "Christian", "Søren", "Anders", "Lasse", "Nikolaj", "Jesper", "Morten", "Jakob", "Martin", "Simon", "Tobias", "Viktor" ],
			sur: [ "Jensen", "Nielsen", "Hansen", "Pedersen", "Andersen", "Christensen", "Larsen", "Sørensen", "Rasmussen", "Jørgensen", "Petersen", "Madsen", "Kristensen", "Olsen", "Thomsen", "Christiansen", "Poulsen", "Johansen", "Møller", "Mortensen", "Knudsen", "Jakobsen", "Mikkelsen", "Lauridsen", "Frederiksen", "Laursen", "Henriksen", "Lund", "Holm", "Toft", "Dahl", "Bach", "Vestergaard", "Østergaard", "Bruun", "Krogh", "Skov", "Friis", "Winther", "Juhl" ] },
		SWE: { first: [ "Erik", "Lars", "Anders", "Johan", "Karl", "Per", "Nils", "Oscar", "Viktor", "Gustav", "Albin", "Hugo", "Elias", "Alexander", "Filip", "Isak", "Linus", "Simon", "Emil", "Jesper", "Marcus", "Joakim", "Fredrik", "Mattias" ],
			sur: [ "Johansson", "Andersson", "Karlsson", "Nilsson", "Eriksson", "Larsson", "Olsson", "Persson", "Svensson", "Gustafsson", "Pettersson", "Jonsson", "Jansson", "Hansson", "Bengtsson", "Jönsson", "Lindberg", "Jakobsson", "Magnusson", "Lindström", "Olofsson", "Lindqvist", "Lindgren", "Berg", "Axelsson", "Bergström", "Lundberg", "Lind", "Lundgren", "Mattsson", "Berglund", "Fredriksson", "Sandberg", "Sjöberg", "Wallin", "Engström", "Eklund", "Danielsson", "Håkansson", "Björk", "Bergman", "Nyström", "Holmberg", "Ekberg", "Nyland" ] },
		POL: { first: [ "Jakub", "Kacper", "Szymon", "Mateusz", "Michał", "Bartosz", "Piotr", "Paweł", "Tomasz", "Krzysztof", "Łukasz", "Adam", "Marcin", "Dawid", "Kamil", "Filip", "Wojciech", "Damian", "Patryk", "Maciej", "Grzegorz", "Rafał" ],
			sur: [ "Nowak", "Kowalski", "Wiśniewski", "Wójcik", "Kowalczyk", "Kamiński", "Szymański", "Woźniak", "Dąbrowski", "Kozłowski", "Jankowski", "Mazur", "Wojciechowski", "Kwiatkowski", "Krawczyk", "Kaczmarek", "Piotrowski", "Grabowski", "Zając", "Pawłowski", "Michalski", "Król", "Wieczorek", "Jabłoński", "Wróbel", "Majewski", "Olszewski", "Stępień", "Malinowski", "Jaworski", "Adamczyk", "Nowicki", "Pawlak", "Górski", "Witkowski", "Walczak", "Sikora", "Baran", "Rutkowski", "Ostrowski", "Kowal" ] },
		NGA: { first: [ "Chinedu", "Emeka", "Tunde", "Femi", "Segun", "Ifeanyi", "Chidi", "Obinna", "Uche", "Kelechi", "Ahmed", "Ibrahim", "Samuel", "Daniel", "Victor", "Godwin", "Sunday", "Ayo", "Kayode", "Babajide" ],
			sur: [ "Okafor", "Okonkwo", "Eze", "Nwosu", "Adeyemi", "Adebayo", "Okeke", "Bello", "Ibrahim", "Abubakar", "Ogunleye", "Oladipo", "Afolabi", "Balogun", "Chukwu", "Obi", "Ogbonna", "Akinwale", "Adewale", "Babatunde", "Olawale", "Danjuma", "Yusuf", "Aliyu", "Igwe", "Okoro", "Agu", "Onuoha", "Anyanwu", "Ibe", "Ajayi", "Ogundipe", "Salami" ] },
		GHA: { first: [ "Kwame", "Kofi", "Kwabena", "Kwaku", "Yaw", "Kwasi", "Kojo", "Emmanuel", "Isaac", "Daniel", "Samuel", "Joseph", "Ebenezer", "Richard", "Prince", "Godfred", "Nana", "Felix", "Eric", "Bernard" ],
			sur: [ "Mensah", "Owusu", "Asante", "Osei", "Agyei", "Ofori", "Amoah", "Darko", "Addo", "Acheampong", "Bonsu", "Danso", "Frimpong", "Gyamfi", "Kyei", "Oduro", "Opoku", "Sarpong", "Tetteh", "Quaye", "Quartey", "Aidoo", "Ampofo", "Antwi", "Badu", "Dankwa", "Donkor", "Fosu", "Kumi", "Larbi", "Nyarko", "Obeng", "Ansah", "Agyeman", "Boakye" ] },
		SEN: { first: [ "Mamadou", "Moussa", "Ousmane", "Cheikh", "Ibrahima", "Abdoulaye", "Pape", "Babacar", "Modou", "Aliou", "Lamine", "Mouhamed", "Saliou", "Assane", "Malick", "Youssou", "Omar", "Alioune", "Serigne", "Boubacar" ],
			sur: [ "Diop", "Ndiaye", "Sarr", "Diallo", "Faye", "Sow", "Gueye", "Mbaye", "Fall", "Seck", "Ba", "Ndour", "Thiam", "Sy", "Camara", "Niang", "Ndao", "Badji", "Diatta", "Dieng", "Wade", "Sall", "Kébé", "Ngom", "Tine", "Samb", "Diagne", "Dione", "Mbodj", "Ndoye", "Gaye", "Coly" ] },
		CIV: { first: [ "Yao", "Kouadio", "Konan", "Aboubakar", "Seydou", "Souleymane", "Ibrahim", "Moussa", "Lassina", "Jean", "Serge", "Wilfried", "Franck", "Hervé", "Arnaud", "Christian", "Cyrille", "Ange", "Brice", "Karim" ],
			sur: [ "Kouassi", "Koné", "Traoré", "Yao", "Bamba", "Coulibaly", "Kouamé", "Diomandé", "Ouattara", "Konan", "N'Guessan", "Kouadio", "Koffi", "Doumbia", "Fofana", "Sangaré", "Dosso", "Kanga", "Aka", "Brou", "Yapi", "Gnagne", "Assi", "Tanoh", "Amani", "Ehouman", "Kra", "Zadi", "Gohi", "Seri", "Zézé" ] },
		CMR: { first: [ "Jean", "Paul", "Pierre", "Serge", "Joël", "Hervé", "Franck", "Stéphane", "Patrick", "Christian", "Brice", "Arnaud", "Michel", "Achille", "Blaise", "Vincent", "Martin", "Olivier", "Yves", "Emmanuel", "Samuel", "Benjamin" ],
			sur: [ "Mbarga", "Ngono", "Etoundi", "Fotso", "Kamga", "Nana", "Ngando", "Essomba", "Manga", "Atangana", "Mballa", "Owona", "Ebanga", "Abega", "Ndongo", "Tchami", "Djeumo", "Kamdem", "Kenmogne", "Nganou", "Tagne", "Wandji", "Fokou", "Nguemo", "Bilong", "Eyong", "Fongang", "Simo", "Ngassa", "Ndjock", "Enow", "Tabi" ] },
		MAR: { first: [ "Youssef", "Mohamed", "Hamza", "Ayoub", "Anas", "Mehdi", "Amine", "Omar", "Yassine", "Karim", "Ilyas", "Adil", "Rachid", "Soufiane", "Bilal", "Zakaria", "Nabil", "Hicham", "Tarik", "Walid", "Ismail", "Reda", "Othmane" ],
			sur: [ "El Amrani", "Benali", "Alaoui", "Idrissi", "Bennani", "Tazi", "Chraibi", "El Idrissi", "Benjelloun", "Lahlou", "Berrada", "Bouzidi", "El Fassi", "Haddad", "Benmoussa", "Ouazzani", "Saidi", "Rahmouni", "Ziani", "El Khattabi", "Bouazza", "Mansouri", "Belkadi", "Benkirane", "Lamrani", "Moussaoui", "Sebti", "Naciri", "Filali", "Kabbaj", "Tahiri", "Zaidi", "Oubella" ] },
		JPN: { first: [ "Haruto", "Ren", "Sota", "Yuto", "Kaito", "Riku", "Takumi", "Daiki", "Kenta", "Shota", "Yuki", "Ryo", "Hiroshi", "Takeshi", "Kazuki", "Kenji", "Naoki", "Shun", "Yusuke", "Koji", "Daisuke", "Takuya", "Ryota" ],
			sur: [ "Sato", "Suzuki", "Takahashi", "Tanaka", "Watanabe", "Ito", "Yamamoto", "Nakamura", "Kobayashi", "Kato", "Yoshida", "Yamada", "Sasaki", "Yamaguchi", "Matsumoto", "Inoue", "Kimura", "Hayashi", "Shimizu", "Yamazaki", "Mori", "Abe", "Ikeda", "Hashimoto", "Yamashita", "Ishikawa", "Nakajima", "Maeda", "Fujita", "Ogawa", "Goto", "Okada", "Hasegawa", "Murakami", "Kondo", "Ishii", "Saito", "Sakamoto", "Endo", "Aoki", "Fujii", "Nishimura", "Fukuda", "Ota", "Takeuchi", "Nakano", "Matsuda", "Harada", "Tamura", "Ueda", "Morita" ] },
		KOR: { first: [ "Min-jun", "Seo-jun", "Ji-ho", "Do-yun", "Ha-jun", "Joon-ho", "Hyun-woo", "Sung-min", "Jae-won", "Dong-hyun", "Seung-ho", "Tae-yang", "Woo-jin", "Jin-woo", "Young-ho", "Sang-woo", "Ji-hoon", "Kyung-min", "Hyun-jun", "Jun-young" ],
			sur: [ "Kim", "Lee", "Park", "Choi", "Jung", "Kang", "Cho", "Yoon", "Jang", "Lim", "Han", "Oh", "Seo", "Shin", "Kwon", "Hwang", "Ahn", "Song", "Jeon", "Hong", "Yoo", "Ko", "Moon", "Yang", "Bae", "Baek", "Heo", "Nam", "Noh", "Ha", "Cha", "Ryu", "Woo", "Min" ] },
		AUS: { lang: "en", first: [ "Lachlan", "Cooper", "Riley", "Bailey", "Jayden", "Brodie", "Harrison", "Hamish", "Dylan", "Jake", "Cameron", "Corey", "Blake", "Mitchell" ],
			sur: [ "Nguyen", "Rossi", "Papadopoulos", "Murphy", "Kelly", "O'Brien", "Martin", "Anderson", "Thomson", "Ryan", "Campbell", "Stewart", "Edwards", "Collins", "Kovac", "Russo" ] },
		USA: { lang: "en", first: [ "Tyler", "Brandon", "Austin", "Jordan", "Cody", "Kyle", "Zach", "Jacob", "Mason", "Logan", "Hunter", "Caleb", "Chase", "Carlos", "Diego", "Malik", "Jalen", "Andre", "Trey", "Cole", "Wyatt", "Gavin", "Brian" ],
			sur: [ "Williams", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez", "Hernandez", "Lopez", "Gonzalez", "Anderson", "Thomas", "Martin", "Perez", "Sanchez", "Clark", "Ramirez", "Lewis", "Scott", "Torres", "Nguyen", "Flores", "Adams", "Nelson", "Rivera", "Campbell", "Roberts", "Brooks", "Reyes", "Morgan", "Coleman", "Price" ] }
	};
	// One country's lists (made once): its own names first, then its language's; a country with "only" keeps to its
	// own surnames (a Scot or a Welshman is not named Smith) but borrows the language's given names.
	const NAME_BOOK = {};
	function nameBook (nat) {
		const k = NAME_NAT[nat] ? nat : "ENG";
		if (NAME_BOOK[k]) { return NAME_BOOK[k]; }
		const n = NAME_NAT[k], L = n.lang ? NAME_LANG[n.lang] : null, uniq = a => [ ...new Set(a) ];
		const sur = uniq(n.only || !L ? n.sur : [ ...n.sur, ...L.sur ]), first = uniq([ ...(n.first || []), ...(L ? L.first : []) ]);
		return (NAME_BOOK[k] = { sur, first, surSet: new Set(sur) });
	}
	// A shown name's surname: "J. García" -> "García", "Ana Brennan" -> "Brennan", "Min-jun Kim" -> "Kim".
	const surnameOf = name => { const s = String(name || "").trim(); const m = /^\S+\.\s+(.+)$/u.exec(s); return m ? m[1] : s.includes(" ") ? s.slice(s.indexOf(" ") + 1) : s; };
	// A name for a man of nat, from his hidden key (no random draw). full: "Pablo García" (coaches, managers); else
	// "P. García". taken: surnames already in his squad (a Set); the pick moves on past them, and adds his.
	function manName (nat, key, taken, full) {
		const b = nameBook(nat), h = hashStr(`${key}|natname`), n = b.sur.length;
		let i = (h >>> 3) % n;
		if (taken) { for (let k = 0; k < n && taken.has(b.sur[i]); k++) { i = (i + 1) % n; } }
		const sur = b.sur[i], first = b.first[(h >>> 17) % b.first.length];
		if (taken) { taken.add(sur); }
		return full ? `${first} ${sur}` : `${[ ...first ][0]}. ${sur}`;
	}
	// Does a name read as nat's? (Its surname is on that country's list.)
	const fitsNat = (name, nat) => nameBook(nat).surSet.has(surnameOf(name));
	// Give a fresh player his country's name, keeping the old one as his hidden key (seedOf, 04): everything that
	// was worked out from his name (age, trait, temper, look, foot) still is, so nothing but the name changes.
	function nameByNat (pl, taken) {
		if (!pl || typeof pl !== "object") { return pl; }
		const key = seedOf(pl), shown = manName(pl.nat, key, taken, false);
		if (shown !== key) { pl.seedName = key; } else { delete pl.seedName; }
		pl.name = shown;
		return pl;
	}
	// The surnames already in your club (squad, bench, academy, B-team), so a new youngster is not a second Smith.
	const clubSurnames = (c = league && league.club) => new Set((c ? [ ...(c.squad || []), ...(c.bench || []), ...(c.academy || []), ...(c.bTeam || []) ] : []).filter(p => p && p.name).map(p => surnameOf(p.name)));
	// A save from before these names keeps the old ones for the squads made up again each time (the other clubs,
	// the national stand-ins, the clubs abroad) until its next season, so this season's form, awards race and
	// transfer lists still match them. regen: one of those squads.
	const natNamesNow = st => !(st && st.regen && league && league.natNames === 0);
	/* An old save (before these names): your own men, and your coaches, keep everything but a name that does not fit
	   their country. Only a name the old lists made (an initial and one of the 34 old surnames; a coach's old first
	   name and surname) is changed, never one you or a league file set (pl.orig.name), and only for a man with an id.
	   The old name becomes his hidden key, so his trait, temper, looks and foot stay. Every record in the save that
	   names him by his id (bids, the dressing room, the assistant's list, promises, the awards race) follows; old news
	   and history lines keep the name he had then. The squads made up each time (the other clubs, the national
	   stand-ins, the clubs abroad) keep their old names until the next season (natNames 0), so this season's form,
	   awards race and transfer lists still match them. Runs once: league.natNames is set after. */
	function fitNamesOnLoad (lg) {
		if (!lg || typeof lg !== "object" || lg.natNames !== undefined) { return []; }
		lg.natNames = 0;
		const c = lg.club;
		if (!c || typeof c !== "object") { return []; }
		const esc = a => a.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
		const oldPl = new RegExp(`^[A-Z]\\. (${esc(SURNAMES)})$`), oldStaff = new RegExp(`^(${esc(FIRST)}) (${esc(SURNAMES)})$`);
		const userNamed = pl => !!pl.orig && typeof pl.orig === "object" && Object.prototype.hasOwnProperty.call(pl.orig, "name");
		const out = Array.isArray(c.loanedOut) ? c.loanedOut.map(L => L && L.pl) : [];
		// (A listed man copied from a computer club or a club abroad stays as his club still has him: by his id, c... or a...)
		const market = (Array.isArray(c.market) ? c.market : []).filter(pl => pl && !/^[ca]/.test(String(pl.id || "")) && !Number.isInteger(pl.cpuClub));
		const mine = [ ...(c.squad || []), ...(c.bench || []), ...(c.academy || []), ...(Array.isArray(c.bTeam) ? c.bTeam : []), ...out, ...market ];
		const taken = new Set(mine.filter(pl => pl && typeof pl.name === "string").map(pl => surnameOf(pl.name)));
		const cands = mine.filter((pl, i) => pl && typeof pl === "object" && typeof pl.id === "string" && pl.id && mine.findIndex(q => q && q.id === pl.id) === i && !pl.seedName && !userNamed(pl)
			&& typeof pl.name === "string" && oldPl.test(pl.name) && NATIONS[pl.nat] && !fitsNat(pl.name, pl.nat));
		// Safe only if nothing in the save names him without his id: a record from before ids (a bid, a list of names,
		// a table keyed by name) would lose him. Any such record, or another man of that name, and he keeps his name.
		const idsOf = new Map();
		for (const pl of cands) { idsOf.set(pl.name, [ ...(idsOf.get(pl.name) || []), pl.id ]); }
		// A list of names beside a list of the same men's ids (the assistant's shortlist, the new deals) is by id.
		const pairOf = (o, k) => (Array.isArray(o[k]) ? [ k === "names" ? "ids" : `${k}Ids` ].map(q => o[q]).find(ids => Array.isArray(ids) && ids.length === o[k].length) : null);
		// Not looked in: the other clubs' men only (their form, their signings), and history that only shows a name
		// (Player of the Month, Team of the Week, last season's awards, your career): it keeps the name he had then.
		const race = lg.race && typeof lg.race === "object" ? lg.race : {};
		// (league.recovered, this week's "available again" note, lists your own men by name only: it is mended below.)
		const unsafe = new Set(), seen0 = new Set([ lg.cpuForm, lg.cpuIn, race.potm, race.totw, lg.awards, lg.career, lg.recovered ].filter(Boolean));
		const scan = (o, key = "") => {
			if (!o || typeof o !== "object" || seen0.has(o)) { return; }
			seen0.add(o);
			const own = typeof o.id === "string" ? o.id : typeof o.pid === "string" ? o.pid : "";
			if (!Array.isArray(o)) {
				for (const k of Object.keys(o)) {
					if (idsOf.has(k)) { unsafe.add(k); }   // a table kept by his name
					if (k.startsWith("You|") && idsOf.has(k.slice(4))) { unsafe.add(k.slice(4)); }   // the awards race from before ids
					const ids = pairOf(o, k);
					if (ids) { o[k].forEach((n, j) => { if (idsOf.has(n) && !idsOf.get(n).includes(ids[j])) { unsafe.add(n); } }); seen0.add(o[k]); }
				}
				// A record of one man by name: by his id is safe, another man's (an id not his, another club's) is not about him.
				if (typeof o.name === "string" && idsOf.has(o.name) && !own && !key.startsWith("You|") && !(typeof o.club === "string" && o.club !== "You")) { unsafe.add(o.name); }
			}
			for (const [ k, v ] of Object.entries(o)) {
				if (Array.isArray(o) && typeof v === "string" && idsOf.has(v)) { unsafe.add(v); }   // a list of names
				scan(v, k);
			}
		};
		scan(lg);
		const renamed = new Map();   // id -> [ old, new ]
		for (const pl of cands) {
			if (unsafe.has(pl.name)) { continue; }
			const old = pl.name;
			nameByNat(pl, taken);
			renamed.set(pl.id, [ old, pl.name ]);
		}
		// Coaches have no id and nothing names them but old notes: a coach on the staff or the shortlist is safe to rename.
		for (const st of [ ...Object.values(c.staff || {}), ...(Array.isArray(lg.staffPool) ? lg.staffPool : []) ]) {
			if (!st || typeof st !== "object" || typeof st.name !== "string" || st.seedName || !NATIONS[st.nat] || !oldStaff.test(st.name) || fitsNat(st.name, st.nat)) { continue; }
			const key = st.name;
			st.name = manName(st.nat, key, null, true); st.seedName = key;
		}
		if (!renamed.size) { return []; }
		// The week's "available again" note names only your own men: each old name there that one man had is now his
		// new one (a name two of yours shared stays as it was; it is only a note, and next week's replaces it).
		if (Array.isArray(lg.recovered)) { const byOld = new Map([ ...renamed.values() ]); lg.recovered = lg.recovered.map(n => (byOld.has(n) && idsOf.get(n).length === 1 ? byOld.get(n) : n)); }
		// Every record that names one of them by his id: { id or pid, name } anywhere in the save.
		const seen = new Set([ race.potm, race.totw, lg.awards, lg.career ].filter(Boolean));
		const walk = o => {
			if (!o || typeof o !== "object" || seen.has(o)) { return; }
			seen.add(o);
			if (Array.isArray(o)) { o.forEach(walk); return; }
			const r = renamed.get(typeof o.id === "string" ? o.id : typeof o.pid === "string" ? o.pid : "");
			if (r && o.name === r[0]) { o.name = r[1]; }
			for (const v of Object.values(o)) { walk(v); }
		};
		walk(lg);
		// Records keyed by his id rather than holding it: the awards race ("You|id"), the assistant's parallel lists.
		for (const tab of [ race.boot, race.glove ]) {
			for (const [ k, e ] of Object.entries(tab && typeof tab === "object" ? tab : {})) {
				const r = k.startsWith("You|") ? renamed.get(k.slice(4)) : null;
				if (r && e && e.name === r[0]) { e.name = r[1]; }
			}
		}
		for (const o of [ lg.assistShort, c ]) {   // the lists of names beside their ids
			for (const k of [ "names", "resigned" ]) { const ids = o && pairOf(o, k); if (ids) { o[k] = o[k].map((n, j) => { const r = renamed.get(ids[j]); return r && n === r[0] ? r[1] : n; }); } }
		}
		return [ ...renamed.values() ];
	}
