/**
 * Names for characters, written for Nonpaper (no outside data). Given names go by the years in which people
 * were commonly born with them; where the list is not dated, the same names serve every period.
 * These are data, not interface, so they are not in the translations.
 */
export const origins = ["it", "en", "fr", "de", "es", "sl", "el", "ar"] as const;
export type Origin = (typeof origins)[number];
export const periods = ["old", "mid", "new"] as const;
/** Born before 1930, from 1930 to 1979, from 1980. */
export type Period = (typeof periods)[number];
export type Gender = "f" | "m";

export const periodOf = (born: number): Period => (born < 1930 ? "old" : born < 1980 ? "mid" : "new");

type Given = Record<Gender, string>;
interface Book {
  given: Record<Period, Given> | Given;
  family: string;
}

const books: Record<Origin, Book> = {
  it: {
    given: {
      old: {
        f: "Adelaide Adele Agnese Albina Amalia Angiola Antonia Argia Armida Assunta Augusta Bianca Carlotta Carolina Caterina Celestina Clelia Clementina Clotilde Concetta Cornelia Delia Dina Domenica Edvige Elvira Emilia Emma Ernesta Erminia Ersilia Ester Eugenia Fedora Filomena Gemma Giacinta Giuditta Giuseppina Ida Ines Iole Iolanda Irma Isolina Italia Lavinia Leonilde Letizia Lidia Livia Luigia Maddalena Matilde Melania Nella Noemi Norma Olga Olimpia Ottavia Palmira Pia Quintilia Regina Rosalia Rosina Santina Teresa Tullia Ubaldina Virginia Vittoria Zelinda",
        m: "Achille Adelmo Adolfo Alceste Alfredo Amedeo Amilcare Angelo Anselmo Antonio Aristide Armando Arturo Attilio Augusto Battista Beniamino Benvenuto Calogero Carmine Cesare Cosimo Dante Domenico Edmondo Egidio Emilio Enea Ercole Ermenegildo Ernesto Ettore Eugenio Evaristo Ferruccio Gaetano Galileo Gennaro Gino Giocondo Giovanni Giuseppe Guglielmo Guido Igino Italo Ladislao Lazzaro Leonida Luigi Nazzareno Nicola Olindo Oreste Orlando Osvaldo Ottorino Pasquale Pietro Primo Quinto Raimondo Remigio Renato Rinaldo Rocco Romeo Ruggero Salvatore Santo Saverio Secondo Silvio Tullio Ugo Umberto Vincenzo Virgilio Vittorio",
      },
      mid: {
        f: "Adriana Alessandra Anna Annamaria Antonella Barbara Bruna Carla Carmela Claudia Cinzia Cristina Daniela Donatella Donata Elena Elisabetta Emanuela Enrica Fiorella Franca Francesca Gabriella Gianna Giovanna Giuliana Grazia Ivana Laura Liliana Loredana Lorena Loretta Lucia Luciana Luisa Manuela Mara Marcella Margherita Maria Mariangela Marina Marisa Marta Maura Mirella Monica Nadia Nicoletta Nora Ornella Paola Patrizia Piera Raffaella Renata Rita Roberta Rosanna Rossana Rossella Sandra Serena Silvana Silvia Simonetta Sonia Stefania Susanna Tiziana Valeria Vanna Vera Viviana",
        m: "Adriano Alberto Aldo Alessandro Andrea Angelo Antonio Bruno Carlo Claudio Corrado Daniele Dario Diego Dino Donato Edoardo Enrico Enzo Ezio Fabio Fabrizio Fausto Ferdinando Flavio Francesco Franco Gabriele Gianfranco Gianni Gianluigi Giorgio Giuliano Ivano Lamberto Leonardo Livio Loris Luciano Lucio Marcello Marco Mario Massimo Maurizio Mauro Michele Moreno Natale Nello Paolo Piero Piergiorgio Raffaele Renzo Riccardo Roberto Rodolfo Romano Sandro Sergio Silvano Stefano Tiziano Tommaso Valerio Vincenzo Vito Walter",
      },
      new: {
        f: "Adele Agata Alessia Alice Ambra Angelica Anita Arianna Asia Aurora Azzurra Beatrice Bianca Camilla Caterina Cecilia Chiara Chloe Diletta Elena Eleonora Elisa Elisabetta Emma Erica Federica Francesca Gaia Giada Gioia Giorgia Giulia Greta Ginevra Ilaria Irene Isabel Jessica Ludovica Lavinia Letizia Linda Lucia Margherita Maria Marta Martina Matilde Melissa Mia Michela Miriam Nicole Nina Noemi Olivia Petra Rebecca Sara Serena Sofia Stella Valentina Vanessa Veronica Viola Vittoria Zoe",
        m: "Alessio Alessandro Andrea Antonio Brando Christian Cristian Daniele Davide Diego Edoardo Elia Elio Emanuele Enea Enrico Ettore Fabio Federico Filippo Francesco Gabriele Giacomo Gioele Giorgio Giovanni Giulio Giuseppe Jacopo Kevin Leonardo Liam Lorenzo Luca Manuel Marco Matteo Mattia Michele Milo Mirko Nathan Niccolò Noah Pietro Raffaele Riccardo Romeo Samuele Santiago Saverio Sebastiano Simone Stefano Teo Tommaso Valerio Vittorio",
      },
    },
    family: "Abate Accardi Agosti Albanese Amato Antonelli Arcuri Baldi Balestra Barbieri Basile Battaglia Bellini Benassi Bernardi Bianchi Boeri Bonetti Borghi Brambilla Bressan Brusati Bruno Caputo Caruso Castelli Cattaneo Cecchi Ceccarelli Colombo Conti Coppola Corsini Costa Cossu D'Amico D'Angelo De Luca De Santis Deledda Donati Esposito Fabbri Farina Favaro Ferrara Ferrero Fiore Fontana Franchi Gallo Galli Garau Gatti Gentile Giordano Giuliani Grassi Greco Guerra Lai Leone Locatelli Lombardi Longo Lorusso Manca Mancini Marchetti Mariani Marini Martinelli Martini Mazza Melis Messina Milani Monti Morelli Moretti Moro Negri Orlando Pace Pagani Palumbo Parisi Pastore Pavan Pellegrini Piras Poli Pozzi Puddu Ricci Rinaldi Riva Rizzo Romano Rossetti Ruggiero Russo Sala Salis Sanna Santoro Sartori Serra Silvestri Sorrentino Testa Tosi Trevisan Valente Valentini Ventura Villa Vitale Zanella Zanetti Zorzi",
  },
  en: {
    given: {
      old: {
        f: "Ada Adelaide Agnes Alma Amelia Beatrice Bertha Bessie Cecily Clara Constance Cora Daisy Dora Doris Dorothy Edith Edna Effie Eleanor Elsie Ethel Eunice Evelyn Florence Flora Frances Gertrude Gladys Harriet Hattie Hazel Henrietta Hilda Ida Irene Ivy Josephine Lillian Lottie Louisa Mabel Maggie Martha Maud Mildred Millicent Minnie Muriel Myrtle Nellie Nora Olive Pearl Phyllis Rose Ruby Sadie Sylvia Theodora Vera Viola Violet Winifred",
        m: "Abel Albert Alfred Ambrose Amos Archibald Arthur Barnaby Bernard Bertram Cecil Chester Clarence Claude Clement Cornelius Cyril Earl Edgar Edmund Edwin Elijah Ernest Eustace Ezra Frank Frederick George Gilbert Harold Harvey Henry Herbert Hiram Horace Hubert Hugh Isaac Jasper Josiah Lawrence Leonard Leslie Lloyd Luther Maurice Milton Nathaniel Norman Obadiah Oscar Percy Ralph Reginald Rufus Rupert Sidney Silas Stanley Theodore Victor Wallace Walter Wilfred",
      },
      mid: {
        f: "Amanda Andrea Angela Anita Ann Anne Audrey Barbara Beverly Brenda Carol Caroline Catherine Cheryl Christine Cynthia Deborah Denise Diana Diane Donna Elaine Elizabeth Ellen Gail Geraldine Gillian Gloria Heather Helen Jacqueline Jane Janet Janice Jean Jennifer Jill Joan Joanne Joyce Judith Julie Karen Kathleen Kim Laura Linda Lisa Lorraine Margaret Marilyn Mary Maureen Michelle Nancy Pamela Patricia Paula Rita Rosemary Ruth Sandra Sharon Sheila Shirley Susan Teresa Tracy Valerie Wendy Yvonne",
        m: "Alan Allan Andrew Anthony Barry Brian Bruce Carl Charles Christopher Clifford Colin Craig Dale Daniel David Dean Dennis Derek Donald Douglas Duncan Eric Eugene Gary Geoffrey Gerald Glenn Gordon Graham Gregory Howard Ian James Jeffrey Jeremy John Keith Kenneth Kevin Larry Malcolm Mark Martin Michael Neil Nigel Patrick Paul Peter Philip Ray Raymond Richard Robert Roger Ronald Roy Russell Scott Simon Stephen Steven Stuart Terence Thomas Timothy Trevor Vincent Warren Wayne William",
      },
      new: {
        f: "Abigail Alexis Alice Alyssa Amber Amelia Amy Aria Ashley Ava Brianna Brooke Caitlin Charlotte Chloe Courtney Danielle Eleanor Ella Ellie Emily Emma Erin Eva Evie Freya Georgia Grace Hailey Hannah Harper Holly Isabella Isla Jade Jasmine Jessica Kayla Kelsey Kiara Lauren Layla Leah Lily Lucy Luna Maya Megan Mia Molly Morgan Natalie Nicole Olivia Paige Phoebe Poppy Rachel Rebecca Samantha Savannah Scarlett Shannon Sienna Skye Sophia Stella Tara Willow Zoe",
        m: "Aaron Adam Aidan Alex Alfie Archie Asher Austin Benjamin Blake Brandon Caleb Callum Cameron Charlie Cody Cole Connor Daniel Declan Dylan Elijah Elliot Ethan Evan Finn Freddie Gabriel Harrison Harvey Hayden Henry Hunter Isaac Jack Jacob Jake Jamal Jayden Jordan Joseph Joshua Justin Kieran Kyle Leo Levi Lewis Liam Logan Lucas Luke Mason Max Miles Nathan Noah Oliver Oscar Owen Reuben Riley Rory Ryan Samuel Sebastian Theo Toby Travis Tyler Wyatt Zachary",
      },
    },
    family: "Abbott Adams Allen Archer Armstrong Bailey Baker Barker Barnes Bennett Blackwood Booth Bradshaw Brennan Brooks Brown Burke Butler Campbell Carter Chambers Clarke Cole Collins Cooper Crawford Cunningham Curtis Dalton Davies Dawson Dixon Doyle Drake Duncan Edwards Ellis Evans Fairchild Finch Fisher Fletcher Forbes Foster Fraser Gallagher Gardner Gibson Goodwin Graham Grant Gray Greene Griffin Hale Hall Hamilton Harper Harris Hart Hawkins Hayes Henderson Holloway Holt Hughes Hunt Jennings Johnson Kelly Kennedy Knight Lambert Lawson Lowell Marsh Mason Matthews Maxwell Miller Mitchell Moore Morgan Morris Murphy Murray Nash Newman Norton O'Brien O'Connor Osborne Palmer Parker Pearce Perry Porter Quinn Reed Reynolds Rhodes Roberts Rowe Russell Sawyer Shaw Sheridan Sinclair Slater Spencer Stone Sullivan Sutton Tate Thornton Turner Vaughan Wade Walsh Ward Warren Watts Webb Wells West Wheeler Whitaker Wilkes Winters Wright Yates",
  },
  fr: {
    given: {
      old: {
        f: "Adèle Albertine Alphonsine Angèle Antoinette Augustine Berthe Blanche Camille Cécile Célestine Clémence Clotilde Colette Émilienne Ernestine Eugénie Félicie Fernande Georgette Germaine Henriette Honorine Jeanne Joséphine Léontine Louise Lucienne Madeleine Marcelle Marguerite Marthe Mathilde Odette Pauline Rosalie Simone Solange Suzanne Thérèse Yvonne",
        m: "Achille Adrien Alphonse Anatole Antoine Armand Auguste Basile Célestin Clovis Edmond Émile Ernest Eugène Félix Fernand Ferdinand Firmin Gaston Georges Germain Gustave Henri Honoré Jules Lazare Léon Léopold Lucien Marcel Marius Maurice Octave Raoul Raymond René Théophile Urbain Victor",
      },
      mid: {
        f: "Agnès Annie Béatrice Brigitte Catherine Chantal Christiane Christine Claudine Corinne Danielle Denise Dominique Éliane Élisabeth Françoise Geneviève Ghislaine Hélène Isabelle Jacqueline Josiane Martine Michèle Mireille Monique Muriel Nathalie Nicole Pascale Patricia Sylvie Valérie Véronique Viviane",
        m: "Alain André Bernard Bruno Christian Christophe Claude Daniel Denis Didier Éric Étienne François Frédéric Gérard Gilles Guy Jacques Jean Jean-Claude Jean-Luc Jean-Pierre Laurent Marc Michel Olivier Pascal Patrick Philippe Pierre Régis Roland Serge Stéphane Thierry Yves",
      },
      new: {
        f: "Alice Amandine Anaïs Aurélie Camille Capucine Charlotte Chloé Clara Élodie Emma Inès Jade Jeanne Juliette Laura Léa Léna Lola Louise Lucie Manon Margaux Marine Mathilde Maëlle Mélanie Nina Océane Pauline Romane Sarah Solène Zoé",
        m: "Adrien Alexandre Antoine Arthur Axel Baptiste Bastien Clément Corentin Damien Enzo Gabriel Guillaume Hugo Julien Jules Kévin Léo Loïc Louis Lucas Maël Mathieu Maxime Nathan Nicolas Nolan Quentin Raphaël Rémi Romain Théo Thibault Thomas Valentin",
      },
    },
    family: "Arnaud Aubert Barbier Baudry Benoît Bertrand Blanchard Bonnet Boucher Bourgeois Brunet Caron Chevalier Clément Colin Delacroix Delmas Deschamps Dubois Dufour Dumas Dupont Durand Fabre Faure Fontaine Fournier Gauthier Gérard Girard Giraud Guérin Hubert Joly Lacroix Lambert Langlois Laurent Leclerc Lefèvre Legrand Lemaire Leroy Marchand Martel Masson Mercier Meunier Michaud Moreau Morin Noël Perrin Picard Pelletier Renard Renaud Rivière Rousseau Roussel Roux Roy Sauvage Simon Tessier Vasseur Vidal Vincent",
  },
  de: {
    given: {
      old: {
        f: "Adelheid Agathe Anneliese Auguste Berta Charlotte Dorothea Edeltraud Elfriede Elise Emma Erna Frieda Friederike Gerda Gertrud Grete Hedwig Helene Hermine Hildegard Ida Irmgard Johanna Käthe Klara Lieselotte Lina Luise Margarete Martha Mathilde Minna Ottilie Paula Rosa Theresia Wilhelmine",
        m: "Adolf Albrecht Alfred Arnold August Bruno Eberhard Emil Erich Ernst Eugen Franz Friedrich Georg Gottfried Gottlieb Gustav Hans Heinrich Hermann Hugo Johann Josef Karl Konrad Kurt Leopold Ludwig Maximilian Oskar Otto Paul Richard Rudolf Theodor Walter Wilhelm Wolfgang",
      },
      mid: {
        f: "Andrea Angelika Anke Barbara Bärbel Birgit Brigitte Christa Claudia Cornelia Dagmar Doris Elke Erika Gabriele Gisela Gudrun Heike Helga Ingrid Jutta Karin Katrin Marion Martina Monika Petra Renate Sabine Silke Susanne Ulrike Ursula Ute",
        m: "Achim Andreas Axel Bernd Detlef Dieter Dirk Frank Gerhard Günter Hans-Jürgen Harald Heiko Heinz Helmut Holger Horst Jens Joachim Jörg Jürgen Klaus Lothar Manfred Markus Matthias Michael Norbert Peter Rainer Ralf Reinhard Rolf Siegfried Stefan Thomas Thorsten Uwe Volker Werner",
      },
      new: {
        f: "Anna Antonia Clara Emilia Emma Franziska Frieda Greta Hannah Ida Jana Johanna Julia Katharina Lara Laura Lea Lena Leonie Lina Lisa Luisa Maja Marie Marlene Mathilda Melina Mia Nele Paula Pia Sarah Sophie Theresa",
        m: "Anton Ben Benedikt Daniel David Elias Emil Erik Felix Finn Florian Fabian Henri Jakob Jan Jannik Jonas Julian Kilian Konstantin Leon Linus Luca Lukas Marvin Maximilian Moritz Niklas Noah Oskar Paul Philipp Simon Tim Tobias Tom",
      },
    },
    family: "Albrecht Arnold Bauer Baumann Beck Becker Berger Bergmann Böhm Brandt Braun Busch Dietrich Engel Fischer Frank Franke Friedrich Fuchs Graf Gruber Günther Haas Hahn Hartmann Heinrich Herrmann Hofer Hoffmann Huber Jäger Kaiser Keller Klein Koch Köhler König Krämer Kraus Krause Krüger Kühn Lang Lehmann Lindner Lorenz Ludwig Maier Mayer Meier Moser Müller Neumann Otto Peters Pfeiffer Pichler Richter Roth Sauer Schäfer Schmid Schmidt Schneider Scholz Schreiber Schröder Schubert Schulz Schuster Schwarz Seidel Simon Sommer Stein Steiner Vogel Vogt Wagner Walter Weber Weiß Werner Winkler Winter Wolf Ziegler Zimmermann",
  },
  es: {
    given: {
      old: {
        f: "Adelina Amparo Ascensión Asunción Aurora Basilia Carmen Catalina Concepción Consuelo Dolores Encarnación Esperanza Eulalia Felisa Francisca Gregoria Herminia Inmaculada Isidora Josefa Jacinta Leonor Luisa Manuela Matilde Mercedes Milagros Natividad Pilar Purificación Remedios Rosario Soledad Teresa Trinidad Visitación",
        m: "Agapito Anselmo Antonio Aurelio Baltasar Benito Braulio Casimiro Cipriano Eladio Eleuterio Eugenio Eusebio Evaristo Faustino Fermín Florencio Gregorio Hilario Higinio Isidro Jacinto Joaquín José Juan Julián Leandro Manuel Mariano Nicolás Pascual Plácido Ramón Saturnino Severino Teodoro Ulpiano Vicente",
      },
      mid: {
        f: "Alicia Amalia Ana Ángeles Antonia Araceli Beatriz Begoña Belén Blanca Cristina Elena Esther Eva Gloria Inés Isabel Juana Julia Lourdes Lucía Luz Magdalena Margarita Marisol Marta Montserrat Nieves Nuria Paloma Raquel Rocío Rosa Silvia Sonia Susana Yolanda",
        m: "Alberto Alfonso Alfredo Andrés Ángel Arturo Carlos César Eduardo Emilio Enrique Ernesto Esteban Federico Félix Fernando Francisco Gerardo Gonzalo Guillermo Ignacio Jaime Javier Jesús Jorge Lorenzo Luis Miguel Óscar Pablo Pedro Rafael Ricardo Roberto Salvador Santiago Tomás Víctor",
      },
      new: {
        f: "Aitana Alba Alejandra Andrea Ariadna Candela Carla Carlota Carolina Claudia Cristina Daniela Emma Irene Jimena Julia Laia Lara Laura Lola Lucía Marina Martina Noa Nerea Olivia Paula Sara Sofía Valentina Valeria Vega Vera",
        m: "Adrián Alejandro Álvaro Aitor Bruno Daniel Dani David Diego Enzo Gael Gonzalo Guillermo Hugo Iker Iván Izan Javier Joel Jorge Leo Lucas Marco Marcos Mario Martín Mateo Nicolás Pablo Rodrigo Rubén Samuel Sergio Thiago Unai",
      },
    },
    family: "Aguilar Alonso Álvarez Arias Benítez Blanco Bravo Cabrera Calderón Campos Cano Carmona Carrasco Castillo Castro Cortés Crespo Cruz Delgado Díaz Domínguez Durán Escobar Espinosa Esteban Fernández Ferrer Flores Fuentes Gallardo Garrido Gil Giménez Gómez González Guerrero Gutiérrez Herrera Hidalgo Ibáñez Iglesias Jiménez León Lorenzo Lozano Marín Martínez Medina Méndez Molina Montero Morales Moreno Muñoz Navarro Nieto Núñez Ortega Ortiz Pascual Peña Pérez Prieto Ramírez Ramos Reyes Ríos Rivera Rojas Román Romero Rubio Ruiz Sánchez Santana Santos Sanz Serrano Soler Soto Suárez Torres Vargas Vázquez Vega Velasco Vidal",
  },
  sl: {
    given: {
      f: "Alenka Alojzija Ana Anica Barbara Breda Cvetka Danica Darja Dragica Eva Frančiška Helena Ivana Jana Jožefa Julija Katarina Katja Ljudmila Lojzka Maja Majda Marija Marjeta Marta Martina Mateja Milena Mojca Nada Neža Nika Polona Rozalija Slavica Sonja Špela Tanja Tatjana Terezija Urša Vesna Vida Zala Zora Zofija",
      m: "Albin Aleš Alojz Andrej Anton Blaž Bogdan Bojan Boris Branko Ciril Damjan Danilo Drago Dušan Franc Gašper Gregor Igor Ivan Jakob Janez Jernej Jože Jožef Jurij Karel Klemen Lojze Luka Marjan Marko Martin Matej Matjaž Miha Milan Miran Mirko Nejc Peter Primož Rok Silvo Srečko Stanislav Stojan Tomaž Vinko Viktor Vladimir Zdravko Zoran Žiga",
    },
    family: "Bajc Bevk Bizjak Božič Cerar Černe Debevec Dolenc Dolinar Erjavec Fabjan Furlan Gaberšček Golob Gorjup Gregorič Hočevar Hribar Humar Jelen Jereb Kavčič Kobal Kocjančič Kos Kosovel Košir Kotnik Kovač Kovačič Kralj Kranjc Lah Lapajne Lavrenčič Likar Lipovec Logar Majer Marušič Mlakar Novak Oblak Pahor Pavlin Petrič Pirc Podgornik Potočnik Rupnik Rutar Sever Skok Šuligoj Štrukelj Tavčar Trček Turk Uršič Vidmar Vodopivec Volk Zajc Zidar Žagar",
  },
  el: {
    given: {
      f: "Aikaterini Alexandra Anastasia Angeliki Anna Anthi Aspasia Athina Charikleia Chrysoula Despina Dimitra Efthymia Eirini Eleftheria Eleni Elpida Eftychia Evangelia Fotini Georgia Ioanna Kalliopi Katerina Konstantina Kyriaki Magdalini Maria Marina Olga Panagiota Paraskevi Pinelopi Sofia Stavroula Styliani Theodora Vasiliki Zoi",
      m: "Achilleas Alexandros Anastasios Andreas Antonis Apostolos Aristidis Charalampos Christos Dimitris Dionysis Evangelos Fotis Georgios Giannis Grigoris Ilias Iraklis Konstantinos Kostas Lefteris Leonidas Manolis Michalis Minas Nikolaos Nikos Odysseas Panagiotis Pavlos Petros Spyros Stavros Stelios Thanasis Theodoros Thomas Vasilis Yorgos",
    },
    family: "Alexiou Anagnostou Antoniou Athanasiou Chatzis Christodoulou Christou Dimitriadis Dimou Economou Galanis Georgiadis Georgiou Giannopoulos Ioannidis Ioannou Kalogeropoulos Karagiannis Karamanos Katsaros Konstantinidis Kostopoulos Kyriakou Lambrou Makris Manos Mavros Michailidis Nikolaidis Nikolaou Oikonomou Panagopoulos Papadakis Papadopoulos Pappas Petridis Samaras Savvas Sotiriou Stathopoulos Theodorou Triantafyllou Tsakalos Vasileiou Vlachos Zafeiriou",
  },
  ar: {
    given: {
      f: "Abir Aicha Aida Amal Amina Asma Aziza Basma Dalia Dina Fadwa Farah Farida Fatima Ghada Habiba Hala Halima Hanan Hayat Houda Iman Ines Jamila Khadija Laila Lamia Latifa Leila Lina Maha Malika Mariam Mona Nabila Nadia Naima Najwa Nawal Noura Rania Rasha Rim Samia Samira Salma Sana Siham Soraya Souad Wafa Yasmin Zahra Zaynab",
      m: "Abdallah Abdelkarim Adel Ahmad Ali Amin Amir Anwar Ayman Aziz Bashir Bilal Driss Fadi Faisal Farid Fouad Ghassan Hakim Hamza Hasan Hicham Hussein Ibrahim Idris Ismail Jamal Kamal Karim Khaled Mahmoud Majid Malek Mansour Marwan Mohamed Mounir Mourad Mustafa Nabil Nadir Nasser Omar Rachid Rafik Ramzi Riad Sami Samir Tarek Walid Yassin Youssef Zakaria Ziad",
    },
    family: "Abbas Abboud Alaoui Amrani Ayoub Aziz Bakkali Bennani Bensalem Bouazza Chaoui Cherif Darwish Fahmy Farah Fares Filali Ghanem Haddad Hakimi Hamdan Hamidi Hariri Hassan Idrissi Ismail Jaber Jaziri Kabbani Karam Khalil Khoury Lahlou Mahfouz Malouf Mansouri Masri Mernissi Nasr Najjar Nassar Othman Qasim Rahal Rahmani Saad Saleh Salem Sayegh Shahin Slimani Tahiri Tazi Youssef Zaki Zidan",
  },
};

const list = (s: string) => s.split(" ").map((n) => n.replace(/ /g, " "));
export const isDated = (o: Origin) => "old" in books[o].given;

export function givenNames(o: Origin, g: Gender, p: Period): string[] {
  const { given } = books[o];
  return list("old" in given ? given[p][g] : given[g]);
}
export const familyNames = (o: Origin) => list(books[o].family);

export interface NameChoice {
  origin: Origin;
  /** Either, when absent. */
  gender?: Gender;
  period: Period;
  /** What the given name, or the surname, starts with. */
  starts?: string;
}

const bare = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** `count` different names, none of them in `taken`; fewer when the choice leaves fewer. */
export function makeNames(c: NameChoice, count = 12, taken: string[] = [], random = Math.random): string[] {
  const first = (c.gender ? [c.gender] : (["f", "m"] as const)).flatMap((g) => givenNames(c.origin, g, c.period));
  const last = familyNames(c.origin);
  const want = bare(c.starts?.trim() ?? "");
  const firstOk = first.filter((n) => bare(n).startsWith(want));
  const lastOk = last.filter((n) => bare(n).startsWith(want));
  const used = new Set(taken.map(bare));
  const out = new Set<string>();
  const pick = (l: string[]) => l[Math.floor(random() * l.length)];
  if (!firstOk.length && !lastOk.length) return [];
  for (let i = 0; i < count * 40 && out.size < count; i++) {
    const name = firstOk.length && (!want || !lastOk.length || random() < 0.7) ? `${pick(firstOk)} ${pick(last)}` : `${pick(first)} ${pick(lastOk)}`;
    if (!used.has(bare(name))) out.add(name);
  }
  return [...out];
}
