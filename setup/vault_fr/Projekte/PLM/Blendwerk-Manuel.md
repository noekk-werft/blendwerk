---
tags: [plm, doku]
stand: 2026-12-25
---

# Blendwerk

Travailler au quotidien avec Blendwerk. Vue d'ensemble et liste des pièces : [[PLM]].

<!-- teil: Premiers pas -->

## En bref

![[Blendwerk-Manuel_Ablauf.svg]]

1. Dans **Blender**, vous concevez et vous attribuez les numéros de pièce. À chaque enregistrement, la synchronisation se fait toute seule.
2. Dans **Obsidian**, vous trouvez les notes des pièces et des assemblages. L'arborescence est le point de départ de tout le reste.
3. **Git** conserve chaque version enregistrée, aussi sur GitHub si vous le souhaitez.

## Termes

| Terme | Signification | Dossier |
|---|---|---|
| **CI** | Un assemblage, par exemple un boîtier avec couvercle et vis | `Baugruppen` |
| **LO** | L'emplacement : quelle pièce se trouve où dans quel assemblage. Chaque emplacement a son propre LO avec un numéro, par exemple `XY-LO-0001`. | `Verknüpfungen` |
| **DS** | Une pièce, conçue par vous ou achetée | `Teile` |
| **Numéro de pièce** | Projet, type et numéro courant : `XY-DS-0001`. Il ne change jamais. | Note et Blender |
| **Révision** | L'état d'une pièce : `v1`, `v2` et ainsi de suite | Note et Blender |
| **Baseline** | Un état figé d'un assemblage avec toutes ses révisions | `Baselines` |

Une pièce n'apparaît dans la nomenclature et dans la vue 3D que si un lien la rattache à l'assemblage.

L'exemple montre une boîte avec un couvercle et quatre équerres identiques. Chaque équerre a son propre LO avec sa propre position, mais elle n'est conçue qu'une seule fois :

![[Blendwerk-Manuel_Begriffe.svg]]

> [!note] Noms allemands dans le coffre
> Les dossiers, les noms de champs et les valeurs de statut sont en allemand dans toutes les langues, car les scripts s'appuient dessus. Les plus importants : `Teile` sont les pièces, `Baugruppen` les assemblages, `Verknüpfungen` les liens, `Stücklisten` les nomenclatures et `Zeichnungen` les plans. Le statut `aktiv` signifie actif, `offen` à décider et `entfallen` supprimé.

<!-- teil: Mise en place -->

## Installation

Il vous faut un ordinateur Windows avec une connexion Internet. L'installation apporte tout le reste ou le télécharge.

1. Décompressez **Blendwerk.zip** : clic droit, **Extraire tout**.
2. Dans le dossier décompressé, double-cliquez sur **Installieren**. Si Windows signale une application inconnue, cliquez sur **Informations complémentaires**, puis sur **Exécuter quand même**.
3. Choisissez en haut à droite **Français** ou **Français (Belgique)**, puis le coffre Obsidian. Si vous n'en avez pas encore, prenez un dossier vide.
4. La fenêtre trouve Blender toute seule. Saisissez le nom pour le cartouche.
5. Fermez Blender et Obsidian, puis cliquez sur **Installer**. Les programmes manquants sont téléchargés. Windows demande votre autorisation.
6. Ouvrez Obsidian. Pour un nouveau dossier, choisissez **Ouvrir un dossier comme coffre**. Si Obsidian vous interroge sur les modules complémentaires, faites confiance au coffre.

![[Blendwerk-Manuel_Installation.png|480]]

L'icône d'arbre et l'icône de cube apparaissent dans la barre de gauche. Obsidian est prêt.

| Programme | À quoi il sert | Nécessaire |
|---|---|---|
| **Obsidian** à partir de 1.9 | Notes, arborescence, vue 3D | oui |
| **Blender** à partir de 4.2 | Conception. Testé avec 5.3. | oui |
| **Python** à partir de 3.10 | Fonctionne de façon invisible en arrière-plan | oui |
| **Microsoft Edge** | Crée les PDF, fait partie de Windows | oui |
| **Git** | Conserve chaque version enregistrée | recommandé |
| **Programme GitHub** | Envoie aussi la sauvegarde sur Internet | non |

**Mettre à jour :** installez le nouveau ZIP de la même façon. Les projets, les paramètres et les notes restent tels quels.

**Vérifier :** dans les paramètres d'Obsidian, sous **Blendwerk**, **Vérifier** indique si tout est prêt.

> [!note] Tout reste sur votre ordinateur
> Blendwerk n'a besoin ni de compte ni de cloud. GitHub est facultatif et se choisit pour chaque projet. Git aussi ne sert qu'à conserver les anciennes versions. Sans Git, il manque seulement la sauvegarde et le journal des modifications.

> [!tip] Changer de langue
> Dans Obsidian, sous Paramètres, Blendwerk, **Sprache / Language**. La langue s'applique aussi à Blender (à redémarrer), aux nomenclatures et aux plans. **Français (Belgique)** utilise les mêmes textes et suit les usages belges pour les dates et les nombres. Les notes existantes restent telles quelles.

> [!note]- Se connecter à GitHub
> Nécessaire uniquement si la sauvegarde doit aussi aller sur GitHub, et une seule fois par ordinateur. Blendwerk affiche le bouton **Se connecter à GitHub** dès qu'il le faut : à la création d'un projet, ou après un clic droit et **Sauvegarder aussi sur GitHub**. Une fenêtre s'ouvre et indique pas à pas ce qu'il faut faire. La connexion elle-même se fait dans le navigateur.

## Relier Blender

L'installation active l'extension **Blendwerk** dans Blender. Pour savoir si elle fonctionne :

1. Ouvrez Blender, placez la souris sur la vue 3D et appuyez sur `N`.
2. L'onglet **Blendwerk** se trouve dans la barre latérale.

![[Blendwerk-Manuel_Blender.svg]]

Si l'onglet manque, cherchez **Blendwerk** sous **Édition**, **Préférences**, **Add-ons** (en anglais **Edit**, **Preferences**) et cochez la case. Les autres réglages et le rôle des boutons de l'onglet sont décrits sous [[#L'onglet Blendwerk dans Blender]].

Si vous avez plusieurs versions de Blender, l'extension est active uniquement dans celle que vous avez choisie. Pour une autre version, relancez l'installation et choisissez cette version.

## Ajouter un projet

1. Cliquez dans l'arborescence sur **Plus**, **Nouveau projet**.
2. Cliquez sur **Parcourir** et choisissez le dossier avec les fichiers Blender. La fenêtre propose un nom et un code, vous pouvez modifier les deux. Le code figure au début de chaque numéro de pièce et ne change plus ensuite.
3. Décochez les sous-dossiers qui ne doivent pas être sauvegardés, par exemple des photos privées.
4. Cliquez sur **Créer le projet**. Le projet peut ensuite être choisi aussi dans Blender.
5. Attribuez les numéros de pièce dans Blender, voir [[#Nouvelle pièce depuis Blender]].

| Option | Effet |
|---|---|
| **Créer un assemblage** | Crée tout de suite un assemblage. La fenêtre propose le nom, qui ne doit exister dans aucun projet. |
| **Sauvegarder à chaque enregistrement dans Blender** | Conserve chaque version des fichiers Blender dès qu'ils contiennent des numéros de pièce. Les autres fichiers du dossier ne sont sauvegardés qu'une fois, à la création du projet. |
| **Envoyer aussi la sauvegarde sur GitHub** | En plus, dans un dépôt privé. Si vous n'êtes pas encore connecté, un bouton vous guide. D'ici là, la sauvegarde se trouve uniquement sur l'ordinateur. Vous pouvez le faire plus tard à tout moment avec un clic droit dans l'arborescence, **Sauvegarder aussi sur GitHub**. |

> [!note]- Pour les utilisateurs avancés : la même chose dans PowerShell
> Dans le dossier des scripts, voir [[#Où se trouve quoi]] :
>
> ```
> python plm_projekt.py --kuerzel XY --name "Nom" --ordner "C:\Projets\Dossier" --sichern --github --baugruppe "Nom"
> ```

## Archiver un projet

Quand un projet est terminé ou en pause, vous pouvez le retirer des listes : cliquez dans l'arborescence sur **Plus**, **Archiver des projets**, puis sur **Archiver** à côté du projet. Dans la même fenêtre, **Récupérer** le fait revenir.

- Le projet ne figure plus dans le choix des assemblages, ni dans **Ajouter une pièce**, **Nouvelle pièce** et **Dossier du projet**, ni dans Blender sous **Attribuer un numéro de pièce**.
- Les fichiers, les notes, les numéros de pièce, les états figés et la sauvegarde restent tels quels. Rien n'est déplacé ni supprimé, et le code du projet reste pris.
- Si l'un de ses assemblages est monté dans un autre projet, il continue d'y fonctionner, y compris dans la nomenclature, la vue 3D et les plans. La fenêtre nomme ces projets.
- S'il manque quelque chose dans la sauvegarde, la fenêtre le signale d'abord. **Archiver quand même** est toujours possible.

**Plus**, **Afficher les projets archivés** les fait réapparaître provisoirement, jusqu'à ce que vous retiriez la coche ou redémarriez Obsidian. Les vues d'ensemble comme `Teile.base` affichent toujours toutes les pièces.

Si vous ouvrez dans Blender un fichier d'un projet archivé, l'onglet **Blendwerk** l'indique et propose le bouton **Récupérer le projet**. L'enregistrement et la sauvegarde continuent normalement, et un message vous le rappelle au premier enregistrement. Si vous y attribuez un nouveau numéro de pièce, le projet redevient actif de lui-même.

<!-- teil: Pièces et assemblages -->

## Pas à pas vers le premier assemblage

Tout le parcours une fois, avec une lampe composée d'un pied et d'un abat-jour, qui se trouvera ensuite sur un bureau. Les chapitres suivants expliquent chaque étape en détail.

1. **Créer un dossier.** Chaque objet a son propre dossier avec son fichier Blender, ici « Lampe ».
2. **Créer le projet.** Dans Obsidian, cliquez dans l'arborescence sur **Plus**, **Nouveau projet**, choisissez le dossier et cliquez sur **Créer le projet**. L'assemblage « Lampe » est créé en même temps.
3. **Ouvrir le fichier.** Choisissez l'assemblage « Lampe » dans l'arborescence et cliquez sur **Ouvrir dans Blender**.
4. **Numéroter les pièces.** Dans Blender, sélectionnez le pied, appuyez sur `N` et cliquez dans l'onglet **Blendwerk** sur **Attribuer un numéro de pièce**. Saisissez la désignation « Pied de lampe » ; la lampe est déjà choisie sous **Ajouter à**. Faites de même avec l'abat-jour.
5. **Enregistrer.** La synchronisation se fait toute seule. Après quelques secondes, les deux pièces se trouvent dans Obsidian avec leurs dimensions et leur aperçu.
6. **Regarder.** Cliquez dans l'arborescence sur **Vue 3D**. Si quelque chose a changé depuis la dernière fois, un message avec le bouton **Régénérer** apparaît en haut.
7. **Ajouter les pièces du commerce.** Le câble et les vis s'ajoutent dans l'arborescence avec **Plus**, **Nouvelle pièce**.
8. **Assembler.** Le bureau est un projet à part. Choisissez-le, cliquez sur **Ajouter une pièce** et prenez la lampe. Saisissez sa position et cliquez dans la vue 3D sur **Régénérer**.

> [!tip] Où une pièce reçoit-elle son numéro ?
> Tout ce que vous concevez dans Blender le reçoit dans Blender. **Nouvelle pièce** dans l'arborescence est réservé aux pièces sans modèle Blender, sinon vous avez la pièce en double.

## Nouvelle pièce depuis Blender

1. Enregistrez le fichier Blender et sélectionnez l'objet.
2. Ouvrez dans la barre latérale (touche `N`) l'onglet **Blendwerk** et cliquez sur **Attribuer un numéro de pièce**.
3. Saisissez la désignation et choisissez l'assemblage sous **Ajouter à**. Le projet est déjà choisi si le fichier se trouve dans son dossier. La note dans Obsidian se crée toute seule, et la pièce figure aussitôt dans l'arborescence.
4. Enregistrez encore une fois. La synchronisation ajoute les dimensions, le volume, l'aperçu et la position dans l'assemblage.
5. Dans l'arborescence, clic droit, **Modifier les propriétés**, et choisissez la matière, par exemple `PETG`. Le poids s'ajoute à la synchronisation suivante.

Avec **Ne pas encore ajouter**, la pièce reste libre. L'arborescence l'affiche alors sous **Pas encore dans un assemblage**, avec un bouton pour l'ajouter.

## Créer une pièce du commerce

Pompe, tuyau, vis : les pièces sans modèle Blender se créent dans l'arborescence.

1. Choisissez l'assemblage et cliquez sur **Plus**, **Nouvelle pièce**.
2. Saisissez la désignation et, si vous le souhaitez, le fabricant, le fournisseur, la référence et le prix. Pour les produits vendus au mètre, réglez **Prix par** sur mètre.
3. **Créer** attribue le numéro de pièce suivant et crée la note. La fenêtre demande ensuite la quantité et l'unité, puis place la pièce dans l'assemblage.

## Utiliser plusieurs fois la même pièce

Quatre équerres identiques sont une seule pièce avec quatre emplacements. Le numéro de pièce reste le même, et chaque emplacement reçoit son propre LO avec position et rotation.

1. Sélectionnez la pièce dans Blender, dupliquez-la avec `Alt+D` et déplacez-la à son nouvel endroit.
2. Enregistrez. La synchronisation crée un LO pour la copie. Le premier exemplaire doit déjà faire partie de l'assemblage.
3. Cliquez dans la vue 3D sur **Régénérer**, et tous les emplacements apparaissent.

Si les objets identiques sont déjà dans le fichier, une seule étape suffit :

1. Sélectionnez tous les objets identiques et cliquez sur **Attribuer un numéro de pièce**.
2. La case **… objets identiques : une pièce avec … emplacements** est déjà cochée. La fenêtre nomme les objets de forme différente, ils ne reçoivent pas de numéro.
3. Enregistrez.

Si l'un des objets sélectionnés a déjà un numéro, le bouton s'appelle **Ajouter comme emplacement supplémentaire de …**. **Attribuer un numéro de pièce** signale aussi s'il existe déjà une pièce identique avec un numéro, et propose un emplacement supplémentaire. Les objets restent à leur place et partagent ensuite une seule forme : si vous en modifiez un, ils changent tous.

- L'arborescence affiche la pièce une seule fois, avec le nombre d'**emplacements**. Cliquez dessus pour les déplier. La nomenclature les additionne en un seul poste.
- Si vous déplacez une copie dans Blender, l'enregistrement ne change que la position dans son LO. La pièce elle-même ne reçoit pas de nouvelle révision.
- Si vous supprimez une copie dans Blender, son LO est conservé avec le statut **supprimé** et n'est plus compté nulle part.
- Pour faire d'une copie une autre pièce, cliquez dans l'onglet **Blendwerk** sur **En faire une pièce à part**, puis attribuez un nouveau numéro de pièce.
- Pour les pièces sans fichier Blender, vous saisissez la position à la main dans **Ajouter une pièce**. C'est facultatif. Pour 15 vis sans place fixe, un seul LO avec la quantité 15 suffit.

## Monter un assemblage d'un autre projet

Chaque objet peut être un projet à part, avec son dossier, son code et sa sauvegarde. Un projet supérieur réunit les assemblages terminés, par exemple un bureau qui contient la lampe et le tiroir.

1. Choisissez l'assemblage supérieur dans l'arborescence et cliquez sur **Ajouter une pièce**. La fenêtre affiche tous les projets sous forme d'arbre : la flèche déplie un assemblage, un clic sur le nom l'ajoute. Le champ de recherche en haut trouve les désignations et les numéros de pièce dans tous les projets.
2. Choisissez l'assemblage de l'autre projet et indiquez sous **Saisir la position de montage à la main** où se trouve son origine. Vous pourrez changer la position plus tard avec un clic droit, **Modifier les propriétés**.

- La nomenclature, la vue 3D et les plans développent l'assemblage jusqu'à la dernière pièce. Une modification est visible partout où il est monté.
- **Figer un état** note aussi l'état de la sauvegarde des projets montés.
- L'origine du fichier Blender sert de référence. Le plus pratique est en général le centre de la face inférieure.
- Une désignation n'existe qu'une seule fois, tous projets confondus. Écrivez donc plutôt « Pied de lampe » que « Pied ».
- Pour retirer quelque chose, faites un clic droit dans l'arborescence et choisissez **Retirer de …**. La pièce elle-même est conservée.

## Déplacer vers un autre projet

Si une pièce ou un assemblage convient mieux à un autre projet, faites un clic droit dans l'arborescence et choisissez **Déplacer vers un autre projet**. Si plusieurs pièces sont sélectionnées, cela vaut pour toutes. La fenêtre montre les nouveaux numéros avant que quoi que ce soit ne change.

- La pièce reçoit le prochain numéro libre de l'autre projet. L'ancien numéro n'est jamais réattribué et reste dans la note sous `alte_nummer` (ancien numéro).
- Un assemblage emporte ses propres pièces si vous le souhaitez. Ce qui est aussi utilisé dans un autre assemblage reste dans son projet.
- La désignation, les emplacements, les cotes, la vue 3D et l'historique sont conservés. Les états figés ne changent pas, et une comparaison avec eux montre le nouveau numéro uniquement comme modification.
- Le fichier Blender reste où il est et continue d'être sauvegardé dans son ancien projet. Quand vous l'ouvrez, l'onglet **Blendwerk** propose les nouveaux numéros avec **Reprendre les numéros**, puis vous enregistrez. D'ici là, Blendwerk trouve aussi la pièce sous son ancien numéro.
- Si la pièce revient plus tard, elle retrouve son numéro précédent.

## Enregistrer dans Blender

À chaque enregistrement d'un fichier avec des numéros de pièce, voici ce qui se passe en arrière-plan :

- Les dimensions et le volume sont mesurés et inscrits dans la note de la pièce. Ce que vous avez écrit vous-même est conservé.
- L'image d'aperçu est renouvelée.
- La version est conservée dans Git et envoyée sur GitHub si le projet est réglé ainsi.
- Si une pièce a changé, sa note l'indique sous **Journal des modifications**. Vous pouvez remplir vous-même la colonne **Raison**, elle est conservée.

Pour la lancer à la main : onglet **Blendwerk**, **Synchroniser maintenant**. Le résultat se trouve dans [[Abgleich]].

## L'onglet Blendwerk dans Blender

Touche `N`, onglet **Blendwerk**. En haut figurent le numéro, la révision et la désignation de la pièce sélectionnée. Un bouton n'apparaît que s'il a quelque chose à faire.

| Bouton | Effet |
|---|---|
| **Attribuer un numéro de pièce** | Demande le projet, le type, la désignation, la révision et l'assemblage, voir [[#Nouvelle pièce depuis Blender]] |
| **Ajouter comme emplacement supplémentaire de …** | Transforme des objets identiques en emplacements de la même pièce, voir [[#Utiliser plusieurs fois la même pièce]] |
| **En faire une pièce à part** | Sépare une copie de son original |
| **Reprendre la révision** | Inscrit la nouvelle révision d'Obsidian, voir [[#Nouvelle révision]] |
| **Appliquer**, **Ignorer** | Accepter ou oublier une nouvelle position venue d'Obsidian, voir [[#Changer une position dans Obsidian]] |
| **Renommer les objets** | Reprend d'Obsidian les noms des emplacements, voir [[#Nommer les emplacements]] |
| **Reprendre les numéros** | Inscrit les nouveaux numéros après un déplacement, voir [[#Déplacer vers un autre projet]] |
| **Récupérer le projet** | Seulement dans les fichiers d'un projet archivé, voir [[#Archiver un projet]] |
| **Ouvrir l'original**, **Mettre à jour** | Seulement dans l'assemblage complet, voir [[#Assemblage complet dans Blender]] |
| **Synchroniser maintenant** | La même synchronisation que lors de l'enregistrement |

Ce qu'un bouton reprend d'Obsidian dans le fichier s'annule avec `Ctrl+Z`. Vous enregistrez ensuite à la main.

Dans Blender, sous **Édition**, **Préférences**, **Add-ons**, **Blendwerk**, se trouvent ces réglages :

| Réglage | Effet |
|---|---|
| **Synchroniser après l'enregistrement** | Désactivé, la synchronisation ne se fait plus qu'avec le bouton |
| **Sauvegarder après l'enregistrement (commit et push avec Git)** | La sauvegarde de chaque version |
| **Recalculer les images d'aperçu** | Les images dans les notes |
| **Dossier des scripts**, **Python** | Laissez vide pour garder ce que l'installation a défini |

## Assemblage complet dans Blender

Choisissez l'assemblage dans l'arborescence et cliquez sur **Ouvrir dans Blender**. Si ses pièces se trouvent dans plusieurs fichiers Blender, Blendwerk les réunit dans une vue commune, chaque pièce à sa position de montage et avec ses matières. Si tout se trouve dans un seul fichier, c'est lui qui s'ouvre.

- **Modifier quelque chose :** la vue commune sert à regarder, les modifications se font dans l'original. Cliquez sur la pièce, puis sur **Ouvrir l'original** dans l'onglet **Blendwerk**. Elle y est déjà sélectionnée.
- **Reprendre la modification :** **Mettre à jour** recompose la vue à partir des fichiers enregistrés. Ce que vous n'avez déplacé qu'ici revient en place. Le prochain **Ouvrir dans Blender** le fait de lui-même.
- **Votre propre version :** vous pouvez ajouter des lumières et une caméra, calculer une image et enregistrer. Avant de recomposer la vue, Blendwerk conserve votre version avec la date dans son nom.
- **Un seul fichier :** clic droit sur l'assemblage, **Ouvrir un seul fichier Blender …**, ou clic droit sur la pièce elle-même.

## Nouvelle révision

Blendwerk garde l'histoire d'une pièce de deux façons :

| | Version sauvegardée | Révision |
|---|---|---|
| **Créée** | à chaque enregistrement dans Blender, d'elle-même | quand vous le décidez |
| **Utilité** | revenir en arrière et comparer | un état qui porte un nom, par exemple avant une impression |
| **S'appelle** | date et heure | `v1`, `v2` et ainsi de suite |
| **Visible dans** | journal des modifications, comparaison en 3D | note, arborescence, nomenclature, plan |

Pour créer une nouvelle révision :

1. Faites un clic droit sur la pièce ou l'assemblage dans l'arborescence et choisissez **Nouvelle révision …**.
2. La fenêtre propose la suivante, `v2` devient `v3`. Inscrivez sous **Raison** ce qui a changé.
3. **Monté dans** énumère les assemblages avec cette pièce. Si la case est cochée, la nouvelle révision s'y applique tout de suite. Sinon l'ancienne reste inscrite.
4. Cliquez sur **Appliquer**. La note contient maintenant, sous **Révisions**, une ligne avec la date et la raison.
5. Dans Blender, le bouton **Reprendre la révision** attend dans l'onglet **Blendwerk**. Cliquez dessus et enregistrez.

L'inverse est possible aussi : dans Blender, augmentez le champ `revision` de l'objet sous **Propriétés de l'objet**, **Propriétés personnalisées**, puis enregistrez. La note et les emplacements suivent.

- Les états figés gardent la révision de l'époque.
- Si Blender et Obsidian indiquent des révisions différentes, [[Abgleich]] les signale. Blendwerk ne modifie aucune des deux.
- Les fichiers exportés portent la révision dans leur nom, par exemple `Boitier_v5.stl`. Si elle manque, [[Abgleich]] le signale.

## Renommer une pièce

Dans Blender, sur l'objet, sous **Propriétés de l'objet**, **Propriétés personnalisées**, modifiez le champ `benennung` (désignation) et enregistrez. La synchronisation renomme la note et adapte tous les liens. Si la pièce est utilisée plusieurs fois, il suffit de modifier un seul objet. Si un seul emplacement doit porter un autre nom, voir [[#Nommer les emplacements]].

- Si vous avez changé le nom dans Blender et dans Obsidian depuis la dernière synchronisation, Blendwerk n'écrase rien. Les deux noms figurent alors dans [[Abgleich]]. Saisissez le même nom des deux côtés.
- Si vous renommez seulement la note dans Obsidian, cela reste ainsi. Blendwerk ne modifie pas votre fichier Blender et signale la différence dans [[Abgleich]].
- Les états figés et les nomenclatures déjà créées gardent l'ancien nom.

## Arborescence

Elle s'ouvre avec l'icône d'arbre dans la barre de gauche.

![[Blendwerk-Manuel_Strukturbaum.svg]]

En haut, vous choisissez l'assemblage et le niveau (1), les boutons se trouvent en dessous (2). Si une pièce est utilisée plusieurs fois, **emplacements** déplie les différents LO (3). **Tout déplier** et **Tout replier** se trouvent juste au-dessus de l'arbre. La roue dentée en haut à droite ouvre les paramètres de Blendwerk.

| Bouton | Effet |
|---|---|
| **Niveau** | Jusqu'à quel niveau l'arbre est déplié |
| **Ajouter une pièce** | Ajouter une pièce ou un sous-ensemble avec quantité et unité |
| **Ouvrir dans Blender** | Voir l'assemblage choisi dans Blender, voir [[#Assemblage complet dans Blender]] |
| **Vue 3D** | Tout l'assemblage en 3D. Chaque ligne de l'arbre reçoit alors une case pour l'afficher ou la masquer |
| **Nomenclature** | PDF et CSV |

Sous **Plus** se trouve ce dont vous avez besoin moins souvent :

| Entrée | Effet |
|---|---|
| **Nouvelle pièce** | Créer une pièce du commerce ou une pièce sans modèle, avec un nouveau numéro |
| **Nouveau projet** | Ajouter un dossier avec des fichiers Blender, voir [[#Ajouter un projet]] |
| **Figer un état** | Conserver l'état actuel |
| **Comparer les états** | Mettre deux états côte à côte |
| **Dossier du projet** | Ouvrir le dossier d'un projet dans l'Explorateur. S'il a changé de place, déplacez d'abord tout le dossier dans l'Explorateur, puis choisissez ici **Changer le dossier du projet**. Blendwerk vérifie que les fichiers Blender s'y trouvent et adapte les liens dans les notes |
| **Archiver des projets** | Retirer des listes les projets terminés ou en pause et les récupérer, voir [[#Archiver un projet]] |
| **Afficher les projets archivés** | Les affiche provisoirement. L'entrée n'apparaît que s'il existe des projets archivés |
| **Afficher l'assemblage de la note ouverte** | Passe à l'assemblage dont la note est ouverte |
| **Afficher les pièces à décider** | Afficher ou masquer les pièces notées mais pas encore retenues |
| **Manuel** | Ouvre ce mode d'emploi. Les paramètres sous **Blendwerk** le proposent en PDF. |

Sous l'arbre apparaît **Pas encore dans un assemblage** si le projet a des pièces libres. **Ajouter** les place dans l'assemblage choisi.

Une pièce avec le statut **à décider** est notée, mais pas encore retenue. Elle ne compte pas dans la nomenclature et y figure à part.

### Clic droit sur une pièce ou un assemblage

| Entrée | Effet |
|---|---|
| **Ouvrir dans Blender** | Pour une pièce, son fichier Blender s'ouvre avec la pièce sélectionnée. Un assemblage s'ouvre en entier, voir [[#Assemblage complet dans Blender]]. Si le fichier est déjà ouvert, le Blender en cours est utilisé |
| **Ouvrir un seul fichier Blender …** | Seulement pour les assemblages composés de plusieurs fichiers. Une fenêtre demande lequel |
| **Ouvrir le dossier du projet** | Affiche le dossier du projet dans l'Explorateur |
| **Sauvegarder aussi sur GitHub** | Crée après coup la copie privée sur GitHub. Visible seulement tant que la sauvegarde se trouve uniquement sur l'ordinateur |
| **Modifier les propriétés** | Indications sur la pièce et sur l'emplacement, voir [[#Modifier les propriétés]] |
| **Nouvelle révision …** | Noter la révision suivante avec sa raison, voir [[#Nouvelle révision]] |
| **Déplacer vers un autre projet** | Un nouveau numéro dans un autre projet, voir [[#Déplacer vers un autre projet]] |
| **Masquer en 3D**, **Afficher en 3D** | Seulement tant que la vue 3D de cet assemblage est ouverte. Vaut pour toutes les lignes sélectionnées |
| **Comparer les versions (3D)** | Voir les formes antérieures de la pièce, voir [[#Comparer les versions d'une pièce en 3D]] |
| **Ouvrir la note** | La note de la pièce ou de l'emplacement |
| **Copier le numéro de pièce**, **Copier la désignation** ou les deux | Place le texte dans le presse-papiers |

Si une pièce est utilisée plusieurs fois, dépliez d'abord **emplacements**, puis faites un clic droit sur la ligne voulue.

### Modifier les propriétés

Ce qui est inscrit sur la pièce vaut partout où elle est utilisée. Ce qui est inscrit sur l'emplacement ne vaut que là.

| Champ | Appartient à | Signification |
|---|---|---|
| **Nom** | Emplacement | Un nom propre à cet endroit, voir [[#Nommer les emplacements]] |
| **Quantité**, **Unité** | Emplacement | pce, mm, cm, m, g ou ml. Avec une position inscrite, un emplacement vaut pour une seule pièce |
| **Statut** | Emplacement | **actif** : montée, **à décider** : notée et comptée à part, **supprimé** : retirée et comptée nulle part |
| **Remarque** | Emplacement | Texte libre |
| **Position**, **Rotation** | Emplacement | En mm et en degrés, voir [[#Changer une position dans Obsidian]] |
| **Statut** | Pièce, assemblage | Texte libre, par exemple « en cours » ou « actuel » |
| **Matière** | Pièce | À choisir parmi les **Matières** des paramètres. Blendwerk en déduit le poids et le prix de la matière |
| **Fabricant**, **Fournisseur**, **Référence** | Pièce du commerce | Indications pour la commande |
| **Prix**, **Prix par** | Pièce du commerce | Par pièce ou par mètre |

La quantité, l'unité, le statut, la remarque et la position de montage peuvent aussi être inscrits dès **Ajouter une pièce**.

### Sélectionner et retirer des pièces

Un clic sélectionne une pièce, un double-clic ouvre sa note. Avec `Ctrl`, vous ajoutez d'autres pièces, avec `Maj` tout ce qui se trouve entre deux. Si la vue 3D du même assemblage est ouverte, les pièces y sont aussi marquées, et inversement.

`Ctrl+C` copie le numéro et la désignation des pièces sélectionnées, une pièce par ligne. Collé dans Excel, cela donne deux colonnes.

Pour retirer des pièces, clic droit et **Retirer de …**, ou touche `Suppr`. Blendwerk demande d'abord confirmation. La pièce, sa note et le fichier Blender sont conservés, et la synchronisation suivante ne ramène pas la pièce. Avec **Ajouter une pièce**, vous la remettez en place.

### Nommer les emplacements

La même pièce se trouve souvent à plusieurs endroits, par exemple une vitre à gauche et une à droite. La pièce porte alors le nom neutre **Vitre**, et chaque emplacement reçoit son propre nom :

1. Dépliez **emplacements**, clic droit sur la ligne, **Modifier les propriétés**.
2. Saisissez par exemple `Vitre gauche` comme **Nom** et cliquez sur **Enregistrer**. L'arbre et la vue 3D affichent le nom aussitôt.
3. Si l'objet doit aussi porter ce nom dans Blender : touche `N`, onglet **Blendwerk**, **Renommer les objets**, puis enregistrez.

Sans nom propre, l'emplacement affiche le nom de l'objet dans Blender. Si vous renommez l'objet dans Blender, le nom suit.

### Changer une position dans Obsidian

1. **Modifier les propriétés**, saisissez la position ou la rotation, **Enregistrer**. L'arbre affiche maintenant **nouvelle position**.
2. Dans Blender, touche `N`, onglet **Blendwerk** : la nouvelle position y attend.
3. **Appliquer** déplace l'objet, **Ignorer** oublie la nouvelle position. `Ctrl+Z` annule le déplacement.
4. Enregistrez dans Blender. C'est seulement alors que la nouvelle position vaut aussi dans Obsidian.

Les pièces sans modèle Blender reçoivent la position tout de suite.

<!-- teil: Voir, vérifier, imprimer -->

## Vue 3D

La liste des pièces de la vue 3D est l'arborescence dans la barre latérale. Elle s'ouvre avec la vue et montre devant chaque ligne la couleur de la pièce et une case :

- La case d'un assemblage agit sur tout son contenu, celle d'un emplacement uniquement sur celui-ci.
- **Toutes les pièces** au-dessus de l'arbre affiche ou masque tout.
- Un clic sur le modèle sélectionne aussi la pièce dans l'arbre, un clic dans l'arbre la marque sur le modèle. Un double-clic sur le nom ouvre la note.

Si l'arbre est fermé, **Plus**, **Afficher l'arborescence** le fait revenir. Les axes en bas à droite tournent la vue.

| Souris dans la vue | Effet |
|---|---|
| Glisser avec le bouton gauche | Tourner |
| Molette | Se rapprocher et s'éloigner |
| Glisser avec le bouton droit | Déplacer la vue |
| Clic sur une pièce | La sélectionner |

| Bouton | Effet |
|---|---|
| **Sélection seule** | Afficher uniquement les pièces sélectionnées |
| **Vue**, **Ajuster** | Direction (iso, avant, dessus et ainsi de suite) et cadrage |
| **Éclaté** | Écarter les pièces : automatiquement dans le sens où chaque pièce sort, vers le haut ou en étoile |
| **Ajouter une cote** | Vos propres cotes pour le plan, voir [[#Ajouter des cotes]] |
| **Plan** | Plan en PDF |
| **Régénérer** | Aller rechercher les modèles dans Blender |
| **Plus**, **Couleurs réelles** | Les matières de Blender au lieu d'une couleur par pièce. Un clic traverse alors le verre jusqu'à la pièce située derrière |
| **Plus**, **Vérifier les collisions** | Chevauchements et plus petits jeux des pièces visibles, voir [[#Vérifier les collisions]] |
| **Plus**, **Ajouter un marqueur** | Un texte à un endroit du modèle, voir [[#Marqueurs et vues enregistrées]] |
| **Plus**, **Enregistrer la vue** | Placer l'image avec ses marqueurs dans une note |

> [!important] Après des modifications dans Blender
> La vue 3D montre les modèles tels qu'ils ont été générés la dernière fois. S'ils ne correspondent plus aux notes ou aux fichiers Blender, un message apparaît en haut. Cliquez d'abord sur **Régénérer**, puis vérifiez ou dessinez.

**Couleurs réelles** montre les couleurs, les images, les attributs de couleur et la transparence. Des motifs calculés, comme le bruit, il ne reste que la couleur moyenne, et les pièces sans matière gardent leur couleur de pièce. Les points de couleur de l'arborescence disparaissent pendant ce temps. Blendwerk retient votre choix.

### Vérifier les collisions

**Plus**, **Vérifier les collisions** compare toutes les pièces visibles dans leur position de montage. Une liste apparaît en bas, un clic sur une ligne montre l'endroit sur le modèle :

- **Rouge :** les pièces se chevauchent. La ligne indique la profondeur.
- **Orange :** des faces se touchent exactement.
- **Jaune :** le plus petit jeu entre deux pièces.

**Afficher les jeux jusqu'à (mm)** fixe la distance à partir de laquelle une paire figure dans la liste. Les grands assemblages demandent un peu de temps : masquez d'abord ce qui n'est pas à vérifier. **Annuler** arrête la vérification et montre ce qui a été trouvé jusque-là.

### Marqueurs et vues enregistrées

1. Cliquez sur **Plus**, **Ajouter un marqueur**, puis sur un endroit du modèle, et saisissez le texte, par exemple « paroi trop mince ici ». Placez les autres marqueurs de la même façon.
2. Cliquez sur **Terminer l'ajout de marqueurs** dans la barre.
3. Choisissez **Plus**, **Enregistrer la vue**. L'image va dans la note de la pièce ou de l'assemblage, sous **Vues**, avec ses marqueurs, un **Titre** et, si vous le souhaitez, un **Commentaire**.

Les marqueurs restent tant que la vue est ouverte. Enregistrez d'abord ce que vous voulez garder. **Plus**, **Effacer les marqueurs** les supprime tous.

## Ajouter des cotes

Cliquez sur **Ajouter une cote**, puis sur le modèle. Le clic s'accroche aux coins et aux arêtes rondes.

| Clics | Résultat |
|---|---|
| Deux coins | Distance, au choix largeur, profondeur, hauteur ou directe |
| Deux arêtes rondes | Entraxe des trous |
| Deux fois la même arête ronde | Diamètre |
| Deux fois le même arc, par exemple un coin arrondi | Rayon, par exemple R5. Si l'arc dépasse le demi-cercle, le diamètre |
| Deux fois un arrondi doux sans arête vive | Rayon ou diamètre. Si deux arrondis s'y rencontrent, par exemple le contour extérieur et le congé d'une arête, une fenêtre demande lequel vous voulez |
| Un arc, puis un autre endroit | Distance depuis le centre de l'arc |

Pour être reconnu comme un arc, un arrondi doit avoir au moins trois segments dans Blender. Les spirales, les cônes et les formes libres n'ont pas un rayon unique, vous obtenez donc une indication au lieu d'une cote. Si un congé fait tout le tour, son rayon est placé là où le plan le montre. Si un arrondi doux est oblique dans l'espace, sa cote apparaît uniquement dans la vue 3D et pas sur le plan.

Les cotes sont enregistrées avec la pièce. Si la pièce change à cet endroit, la cote devient rouge et n'apparaît plus sur le plan. Supprimez-la et ajoutez-la à nouveau.

## Plans

**Plan** dans la vue 3D. Les pièces masquées ne sont pas dessinées. Les PDF se trouvent dans le dossier `Zeichnungen`.

**Plan éclaté :** direction et écartement tels que vous venez de les régler. Les repères correspondent à la nomenclature, qui figure sur la même feuille.

![[Blendwerk-Manuel_Explosionszeichnung.png|420]]

**Plan en trois vues :** vue de face, vue de dessus et vue de gauche (méthode de projection 1), pour une pièce ou tout l'assemblage. L'échelle est choisie automatiquement. Vous pouvez ajouter les arêtes cachées, vos propres cotes et une coupe A-A.

![[Blendwerk-Manuel_Dreitafel.png|420]]

Une fenêtre pose ces questions avant de créer le plan :

| Choix | Signification |
|---|---|
| **Type de plan** | Plan en trois vues ou image de la vue 3D. Si le curseur **Éclaté** est sur 0, l'image devient un plan d'ensemble |
| **Objet du plan** | Tout l'assemblage ou une seule pièce |
| **Vue de face** | Le côté affiché comme vue principale en haut à gauche |
| **Arêtes cachées** | Les dessiner en traits interrompus |
| **Coupe A-A** | Vue de face ou de côté en coupe. **Position de la coupe** déplace le plan de coupe |
| **Cotes personnelles** | Inscrire les cotes créées avec **Ajouter une cote** |
| **Feuille** | A4 portrait ou A3 paysage |
| **Style** | Dessin au trait ou en couleur par pièce |

Les choix de **Objet du plan** à **Cotes personnelles** n'existent que pour le plan en trois vues.

> [!note] Même jour, même fichier
> Un deuxième plan du même type le même jour remplace le premier. Pour garder les deux, renommez d'abord le premier.

La mise en page suit les normes allemandes DIN, mais elle n'a pas été vérifiée à partir de leur texte. Les tolérances générales et les états de surface ne figurent pas sur la feuille.

## Nomenclature

**Nomenclature** dans l'arborescence place une feuille A4 avec cadre et cartouche dans `Stücklisten`. Vous pouvez ensuite l'ouvrir et l'imprimer, créer un brouillon d'e-mail dans Outlook ou ouvrir le CSV. Rien n'est envoyé automatiquement.

- À l'impression, choisissez l'échelle **Taille réelle**.
- Le poids vaut pour une pièce pleine. Seul le slicer connaît le remplissage.
- Blendwerk calcule le prix de matière des pièces imprimées dès que le prix au kilogramme figure dans les paramètres sous **Blendwerk**, **Matières**. Vous y ajoutez aussi d'autres matières. Un prix propre dans la note d'une pièce est prioritaire.
- S'il manque un prix ou un poids, la ligne sous le tableau indique combien de postes sont connus.

## Figer et comparer des états

**Plus**, **Figer un état** note quelles pièces font partie de l'assemblage et dans quelle révision, par exemple avant une impression. Avec les cases, vous incluez des pièces à décider ou vous en laissez de côté. C'est ainsi que naissent les variantes d'un même assemblage.

**Plus**, **Comparer les états** demande **A (ancien)** et **B (nouveau)**. B peut aussi être l'**état actuel**, c'est-à-dire l'assemblage tel qu'il est maintenant. Le résultat montre les différences, avec un fichier Excel à côté :

- **Vert :** nouveau
- **Jaune :** modifié
- **Rouge :** supprimé

## Comparer les versions d'une pièce en 3D

Faites un clic droit sur une pièce dans l'arborescence et choisissez **Comparer les versions (3D)**. Ou ouvrez la comparaison avec l'icône de cube dans la barre de gauche et cherchez une pièce avec **Choisir une pièce**. A est la version précédente, B la plus récente, les listes les contiennent toutes.

Les versions viennent de la sauvegarde du projet : chaque enregistrement dans Blender compte, mais seules les versions dont la forme a changé figurent dans la liste. Un simple déplacement ou une rotation ne donne pas de nouvelle version. La première fois, Blendwerk lit tous les fichiers sauvegardés, ce qui peut prendre une minute. Ensuite, c'est rapide.

- **Côte à côte**, **Superposées** avec un curseur de fondu ou **Écart de B par rapport à A**. Dans l'écart, B est plus petit que A là où c'est bleu et plus grand là où c'est rouge. **Échelle ± mm** fixe l'écart à partir duquel la couleur est pleine, vide signifie automatique.
- **Coupe** selon X, Y ou Z. Le curseur déplace la coupe, **inverser** montre l'autre moitié. Les surfaces de coupe sont hachurées, vous voyez ainsi l'épaisseur des parois et la matière pleine. En superposition, le gris est commun aux deux, l'orange se trouve seulement dans A et le bleu seulement dans B. Si un modèle n'est pas fermé, la coupe y reste ouverte et une indication apparaît en bas à gauche.
- **Mesurer** et **Marqueur** comme dans la vue 3D, aussi sur la surface de coupe. **Enregistrer la vue** place l'image dans la note de la pièce, **Plus**, **Effacer les marqueurs** enlève les marqueurs.
- Si l'origine de la pièce a bougé entre les versions, Blendwerk place B sur A. La ligne du bas indique de combien.
- Sous les versions, les deux listes contiennent aussi les fichiers STL et GLB des dossiers de projet. Vous comparez ainsi, par exemple, la version actuelle avec ce que vous avez imprimé. Blendwerk ne déplace aucun fichier. **Plus**, **Rechercher à nouveau les fichiers** trouve les nouveaux.

> [!note] Pièces déplacées
> Si une pièce se trouve entre-temps dans un autre fichier Blender du même projet, son historique reste entier. Il en va de même après **Déplacer vers un autre projet**. Si vous avez changé le numéro à la main, inscrivez l'ancien comme `alte_nummer` (ancien numéro) dans la note de la pièce. Les versions de cette époque figurent alors aussi dans la liste.

<!-- teil: Aide -->

## Si quelque chose ne fonctionne pas

| Ce que vous voyez | Cause habituelle |
|---|---|
| Une pièce manque dans la nomenclature ou dans l'arbre | Elle ne fait pas partie de l'assemblage : cliquez dans l'arborescence sous **Pas encore dans un assemblage** sur **Ajouter**, ou sur **Ajouter une pièce** |
| Une pièce manque seulement dans la vue 3D | Aucun modèle avec ce numéro de pièce dans Blender, ou masquée parce qu'elle est encore à décider |
| La vue 3D montre un ancien état | Cliquez sur **Régénérer** |
| La vue 3D reste vide | Les pièces n'ont pas de modèle. Attribuez le numéro de pièce à l'objet dans Blender, enregistrez et cliquez sur **Régénérer** |
| La comparaison ne contient qu'une version | La forme n'a pas changé depuis la première sauvegarde, ou le projet n'a pas de sauvegarde. Après un changement de numéro à la main, il manque peut-être `alte_nummer` dans la note |
| Une pièce a été créée deux fois par erreur | Faites un clic droit sur celle en trop dans l'arborescence et choisissez **Retirer de …**. Elle n'est alors plus comptée nulle part |
| Une copie de Blender manque | Le premier exemplaire ne fait pas encore partie de l'assemblage, ou vous n'avez pas cliqué sur **Régénérer** après l'enregistrement |
| L'une de vos cotes manque sur le plan | La pièce a changé, aucune vue ne montre la cote en vraie grandeur, ou l'option **Cotes personnelles** est désactivée |
| Le PDF n'est pas créé | Le fichier est encore ouvert dans un autre programme |
| Le poids manque | La matière manque ou ne figure pas dans les paramètres sous **Blendwerk**, **Matières** |
| Un message dit que les scripts Blendwerk manquent | Relancez l'installation |
| L'onglet **Blendwerk** manque dans Blender | Voir [[#Relier Blender]] |
| **nouvelle position** ne disparaît pas | Pas encore appliquée dans Blender, ou pas enregistrée ensuite |
| Une pièce ne se modifie pas dans l'assemblage complet dans Blender | C'est voulu. Cliquez sur la pièce, onglet **Blendwerk**, **Ouvrir l'original** |
| **Reprendre la révision** ne disparaît pas | Pas encore cliqué dans Blender, ou pas enregistré ensuite |
| Un nouveau bouton manque après une mise à jour | Rechargez Obsidian avec `Ctrl+R` |

## Paramètres

La roue dentée en haut à droite de l'arborescence les ouvre. Ou dans Obsidian sous **Paramètres**, **Blendwerk**.

| Paramètre | Effet |
|---|---|
| **Sprache / Language** | Pour Obsidian, Blender, les nomenclatures et les plans |
| **Manuel** | **Ouvrir** ou **En PDF** pour l'imprimer |
| **Installation** | **Vérifier** montre si Blender, Python et la sauvegarde sont prêts |
| **Matières** | Nom, masse volumique et prix par kilogramme. **Modifier** les change et les complète |
| **Autres dossiers de recherche** | Dossiers supplémentaires avec des fichiers STL et GLB pour la comparaison en 3D, un chemin par ligne |
| **Dossier des scripts**, **Python** | Inscrits par l'installation. Vider le champ rétablit cette valeur |

## Touches et commandes

| Touche | Où | Effet |
|---|---|---|
| `Ctrl` et clic | Arborescence | Sélectionner d'autres pièces |
| `Maj` et clic | Arborescence | Sélectionner toutes les pièces entre les deux |
| Double-clic | Arborescence | Ouvrir la note |
| `Ctrl+C` | Arborescence | Copier le numéro de pièce et la désignation |
| `Suppr` | Arborescence | Retirer de l'assemblage, après confirmation |
| `N` | Blender | Barre latérale avec l'onglet **Blendwerk** |
| `Ctrl+P` | Obsidian | Toutes les commandes. Tapez `Blendwerk` pour voir celles de Blendwerk |

Avec `Ctrl+P`, vous accédez aussi sans l'arborescence à :

- **Ouvrir le manuel**, **Manuel en PDF**, **Vérifier l'installation**
- **Ajouter un projet**, **Créer une pièce (pièce du commerce)**, **Arborescence de l'assemblage**
- **Comparer les révisions** et, dans une note avec des liens vers des fichiers STL ou GLB, **Comparer les révisions de cette note**
- quand la note d'un assemblage est ouverte : **Afficher l'assemblage en 3D**, **Créer la nomenclature de l'assemblage**, **Figer un état de l'assemblage**, **Comparer les états de l'assemblage**
- quand la note d'une pièce est ouverte : **Comparer les versions de cette pièce (3D)**

Vous attribuez vos propres raccourcis dans Obsidian sous **Paramètres**, **Raccourcis clavier**.

## Où se trouve quoi

| Quoi | Où |
|---|---|
| Notes, PDF, modèles 3D | Obsidian, `Projekte/PLM` |
| Scripts et paramètres | Le dossier est indiqué dans les paramètres d'Obsidian sous **Blendwerk**, en général `%USERPROFILE%\Blendwerk\werkzeuge`. Les paramètres se trouvent dans `plm_config.json`. |
| Assemblages complets pour Blender | `%USERPROFILE%\Blendwerk\baugruppen`. Peut être supprimé, Blendwerk les recompose. Les versions que vous avez enregistrées s'y trouvent aussi. |
| Sauvegarde sur l'ordinateur | Dossier `repos` à côté des scripts. Ne le supprimez pas en faisant du rangement, toutes les anciennes versions s'y trouvent. |
| Sauvegarde sur Internet | GitHub, un dépôt privé `plm-…` par projet |

Les noms du cartouche se trouvent dans `plm_config.json` sous `schriftfeld`.
