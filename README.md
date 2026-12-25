# Exegeezer

Exegeezer is a web app for structural reading and composition.

1. [Entities](#1-entities): what there is, and the properties and states of each
2. [The interface](#2-the-interface): the pages, what each shows and what you can do there
3. [The text viewer (Superscript)](#3-the-text-viewer-superscript): its modes, views and tools

## 1. Entities

| Entity | What it is | Available |
| --- | --- | --- |
| [Text](#texts) | A piece of writing: linear (arranged in sections and paragraphs) or non-linear ([beadwork](#beadwork)) | Yes |
| [Commentary](#commentaries-and-comments) | A text about another text, holding your comments on it | Yes |
| [Persona](#personae) | A name you write under | Yes |
| [Collection](#collections) | | Forthcoming |
| [Anthology](#anthologies) | | Forthcoming |
| [Translation](#translations) | | Forthcoming |

Personae, texts and commentaries also depend on [users](#users) and [tags](#tags).

### Texts

#### The two kinds of text

| Kind | Icon | Made in | Shape |
| --- | --- | --- | --- |
| **Linear** | A branch, upside down | [Stringing](#stringing-and-beading) | Sections and paragraphs in order |
| **Non-linear** ([beadwork](#beadwork)) | A webhook | [Beading](#beading) | Bubbles tiling a plane, linked to their neighbors |

A text keeps the kind it was made with. Everything below about texts holds for both kinds, except where it speaks of sections or order.

#### What a text is made of

A linear text:

- **Paragraphs** hold the words. Each may also have a short title and a longer description.
- **Sections** are headings, at levels 1 to 6. A section runs until the next heading of the same or a higher level, so sections nest. When writing, every paragraph must be inside a section.
- **Front matter and back matter** are top-level sections marked as such (a title page, a bibliography, appendices). They stay in the text, but the views and their overview maps leave them out, so they don't count in section colours, sizes or numbering.

A paragraph or section is content in its own right and can appear in more than one text. A publication, a palimpsest and a sealed text keep their words unchanged even where another text shares them.

#### Beadwork

A non-linear text is made of **beads** and **linkages**, and its beads can be grouped into **regions**.

- Every beadwork has a **tessellation**, chosen when it is made and kept for good: **triadic** (triangles), **tetradic** (squares) or **hexadic** (hexagons).
- Each bead is a tile. Beads are **neighbors** when their tiles share a side, so a bead has at most three, four or six neighbors. Touching at a corner doesn't count, and the corners are drawn shaved off.
- A bead is a **paragraph bubble** (words with an optional title and description) or a **text bubble**. There are no section bubbles.
- A paragraph bubble is written in the beadwork, or **loaded from Exegeezer**: a copy of one paragraph of a **public** linear text whose words you may read, one paragraph at a time. Private comments can't be loaded. Editing the copy leaves the original alone. Where the text came from, and its rights, come with it.
- A **text bubble** stands for a text in Exegeezer that you may read. It shows that text's title, authors and publication date (none for an unpublished text), never its words, and can't be opened out into bubbles. The text itself can be opened in a new Superscript tab. Texts can't be brought in from outside as bubbles, and a beadwork can't hold a bubble of itself.
- A reader who may not read a bubbled text sees its bubble blurred and marked **Confidential**, and is told nothing about it. Paragraph bubbles are seen by whoever may read the beadwork.
- The **first bead** goes in the middle of the board. After that a bead can go on any empty tile. A **detached** bead, sharing no side with another, can't be linked until it has a neighbor.
- Every tile has an **axis label**, which is its place and doesn't change: a number for each direction the tessellation runs, all zeros for the middle tile. In **tetradic** beadwork, `(x, y)`, counting right and down, and neighbors differ by 1 in one number. In **triadic**, `(a, b, c)`, adding to 0 on a tile pointing up and 1 on one pointing down, and neighbors differ by 1 in one number. In **hexadic**, `(a, b, c)`, adding to 0, and neighbors differ by 1 in two numbers, one up and one down.
- A bead that is deleted is removed, with its linkages.
- A text can't be deleted while it is a bead in anybody's beadwork (see [held texts](#held-texts)). Once it is recanted or burned, its bubble stays as a **ghost bead**, marked **Recanted** or **Burned**, with the title, authors and publication date it showed. The authors' names are kept as they were at the time. A reader who may not read the text still sees **Confidential**.
- Neighbors need no explanation. A **linkage** gives their shared side one: a title, a description, tags and a direction (none, either way, or both), all optional. There is at most one to a side.
- A linkage is about two beads being neighbors, so **moving or removing either bead breaks it**.
- A **region** is a group of beads, as a section is a group of paragraphs, but its beads needn't touch. It has a title and a description, both optional, and a colour: one of the theme's accent colors (yellow stays with front and back matter), chosen or picked automatically.
- Regions **don't nest**, but they **overlap**: a bead can be in several, or in none. A moved bead stays in its regions; a removed one leaves them. A region may be empty, and a beadwork holds at most 100.
- Recanting hides what the beads, linkages and regions say. Burning erases paragraphs and linkages, whose places remain, and the regions' titles and descriptions (their beads and colours remain), and removes the text bubbles. Wiping removes every bead and region. A fork copies beads, linkages and regions, without the linkages' tags.
- Beadwork can't be commented on yet, can't be imported into a linear text, and can't be your About.

#### Properties

| Property | Notes |
| --- | --- |
| Kind | Linear or non-linear; a non-linear text also has its tessellation |
| Title | Required |
| Description | Optional |
| Type | Original text or commentary |
| Authors | One or more personae, in order. A new text is by your "self" persona |
| Editors | Personae invited to change the words |
| Renunciations | The record of authors who have [renounced](#renouncing-authorship) the text |
| Production status | How far along the text is. See [below](#production-status) |
| Publication time | Sealed texts only |
| Published | The date it was published. Texts published before dates were kept have none |
| Visibility | **Private** or **public**, chosen when the text is created |
| Circulation | Who a private text is shared with, and whether they may read or comment |
| Commenting | Who may [comment](#who-may-comment) |
| Tags | See [Tags](#tags) |
| Rally type | Recorded when a text's first [rally](#rally) was run. "Compose" is the only type in use so far |
| Imported details | For imported text: its source, author, publisher, licence, rights and the like |
| Licence | Only for a text holding a work under a Creative Commons ShareAlike licence, which it then carries (see [ShareAlike licences](#sharealike-licences)) |
| Created, last changed | Dates |

A text's **head** is its information (title, description, authors, editors, renunciations, status, tags, dates and imported details). Its **tail** is the commentaries on it. Anyone who may read a text may read its head, whatever has happened to its words.

#### Production status

| Status | Meaning | How a text gets it |
| --- | --- | --- |
| Draft (delta) | Not yet shared or published | Every new text starts here |
| Scribble (scribble) | A working label with no special rules yet | Chosen in the text's settings |
| Manuscript (signature in a scroll) | A text that has been circulated | Circulating a draft |
| Under review (reading glasses) | A working label with no special rules yet | Chosen in the text's settings |
| Sealed (shield in a bookmark) | Waiting to be published at a set time | Chosen in the text's settings, with a time |
| Published (megaphone) | Released to the public | Chosen in the settings of a public text, or when a sealed text's time comes |
| Recanted (blank face) | A publication whose words are withdrawn from view | Recanting |
| Burned (cigarette) | A publication whose words are destroyed | Burning |

The name in brackets describes the status's icon.

- Once a text has been circulated, **manuscript** takes the place of **draft** among the statuses you can choose. Circulating a scribble or a text under review leaves its status as it is.
- Only a public text can be published. Making a text public does **not** publish it: a draft, scribble, manuscript or text under review can be public.
- Recanted and burned are never chosen from a list.

#### Visibility and circulation

- A **private** text is seen by its authors and editors, by those it is circulated to, and, if it is a commentary, by the authors and editors of the text it is on.
- A **public** text can be read by any signed-in user.
- **Circulating** shares a private text with chosen users to **read** or to **comment**. Circulation never lets anyone edit, and it lasts only while the text is private.

#### Sealed texts

Sealing sets a text to publish itself. It applies only to texts not yet published.

- You give a publication time still to come. When it arrives, the text becomes **published**, and **public** if it wasn't.
- Nobody can edit a sealed text, authors and editors included: its words, title and description are fixed, and it can't be wiped clean.
- Sealing can't be undone.
- The publication time can't be changed, earlier or later, and a sealed text can't be published before it.
- Its distillates are sealed with it: none can be added, changed or deleted, and all of them are published with it.
- A sealed text can be deleted. Its visibility, circulation, commenting setting, authors, editors and tags can still change.
- Commenting stays open, and commentaries on a sealed text can still be edited.

#### Publications

A **publication** is a text that is both public and published.

- Its words, title, description, authors, status and visibility are fixed. Only its commenting setting and tags can change.
- It is never deleted. It can only be [repressed](#repression), or [renounced](#renouncing-authorship) by one of its co-authors.
- Its distillates have a publication status of their own. Publishing a text asks whether to publish all of them, none, or to choose which (the view for choosing is still to come). Unpublished ones are seen only by the text's authors and editors.

#### Held texts

A text is **held** while a bead stands for it, in anybody's beadwork, yours included. So is a text with a commentary that is held, recanted or burned, since deleting a text deletes its commentaries.

- A held text **can't be deleted**. It can be **recanted** or **burned** instead, even if it is private or was never published. A sealed text can be burned, not recanted.
- It can be deleted again once no bead stands for it, unless by then it has been recanted or burned.
- Derecanting puts a text back as it was.
- When an account is deleted, its held texts that were never published are burned instead of destroyed.

#### Repression

- **Recanting** hides a publication's (or held text's) words. Authors and editors still see them. The head and tail stay as readable as before. A recanted text can be **derecanted**, which restores it.
- **Burning** destroys the words of a publication, recanted text or held text for good, including headings and paragraph titles and descriptions. The empty places remain, so that comments stay attached. The head and tail remain. Only that one text is burned: words another text also uses stay in the other text.

A recanted or burned text is a **palimpsest**. It can't be edited or deleted, and takes no new comments.

#### Renouncing authorship

On a co-authored text, an author persona can leave by **renouncing** it. The renunciation stays on record. An ordinary renunciation can be undone. A renunciation **with extreme prejudice** never can. A persona that has renounced a text returns only by undoing the renunciation.

#### Deleting, wiping and forking

- **Deleting** is for texts that aren't publications, palimpsests or [held](#held-texts). It destroys the words, the head, and every commentary on the text. It can't be undone.
- **Wiping clean** erases a text's content and keeps the text and its settings. Publications, palimpsests and sealed texts can't be wiped, nor can a commentary holding comments in [public memory](#public-memory).
- **Private texts are never copied.** Only a public text can be forked, imported into another text, seeded from, or have a paragraph loaded from it.
- **Forking** makes your own copy, titled `COPYOF--` followed by the original title, as a private draft. An author's fork keeps the whole text and its commenting setting, under those of the original's authors that are yours alone (otherwise your "self"). Anyone else's fork holds only what they are shown, under their "self" persona. Tags aren't copied. Forking a commentary makes another commentary on the same text.

#### Roles

| Role | May |
| --- | --- |
| **Author** | Edit the words, change settings, circulate, publish, seal, delete, wipe and repress, subject to [agreement](#agreement) |
| **Editor** | Edit the words, and **propose** changes of status, visibility and circulation, deletion, repression and the marking of comments. The authors decide |
| **Reader** | Read, if the text is public or circulated to them, and comment where allowed |

Editors join by invitation: an author invites a persona from the text's settings, and its users accept. Authors also join only by invitation, but the interface has no field for inviting one yet.

#### Agreement

A persona can belong to more than one user. Changes to a text's settings, its repression, deletion and wiping, and the marking of its comments, wait until **every user of every author persona** agrees. Writing a text's words doesn't wait. Renouncing a text, or undoing a renunciation, needs only the users of that persona. Whatever waits is listed under **Requests** on your profile, where it can be accepted, declined or withdrawn.

### Commentaries and comments

A **commentary** is a text in its own right, written about another text (its **referent**). A commentary can itself be commented on. Comments on anthologies will follow when anthologies do.

A **comment** is a paragraph of a commentary, attached to one or more paragraphs of the referent. Commenting on a section comments on all its paragraphs.

#### Beginning a commentary

- Your first comment on a text creates a commentary for you, titled after the authors and the text, as in "Commentary on Ana's Title".
- You can also start a new, empty one, titled `COMMENTARY ON -- ` followed by the title.
- You may have several commentaries on one text. New comments go to your first one that isn't repressed.
- A new commentary is written as your "self" persona.

#### Status and visibility

A commentary's status and visibility **follow its referent** and can't be set directly.

| Referent | Commentary |
| --- | --- |
| Not yet published | Takes the referent's status |
| Published, recanted or burned, and the commentary has a public comment | Published |
| Published, recanted or burned, and no comment is public | Draft, or manuscript if it has been circulated |

A commentary is public only when its referent is public and at least one of its comments is marked public. A commentary that its own authors have repressed stays repressed.

#### Private and public comments

- A new comment is **private** unless you mark it **public**. A private comment is seen by those who author or edit the referent or the commentary.
- You can mark single comments, or the whole commentary.
- Authors and editors of a commentary can edit and delete its comments until they are locked.

#### Public memory

A public comment on a published text (including one since recanted or burned) has entered **public memory**. It can't be changed, hidden or deleted. The commentary's other comments stay open.

#### Who may comment

Each text has a commenting setting:

| Setting | Who may comment, besides authors and editors |
| --- | --- |
| Authors only | Those a private text is circulated to with comment access |
| Authors and by invitation | Also, once the text is public, those it was circulated to with comment access |
| Authors, by invitation, and by request | The same for now: there is no way to send a request yet |
| Anyone | Anyone who can read the text, once it is public |

Repressed texts take no new comments.

#### Tags on commentaries

Tags on a commentary describe the **referent**, not the commentary.

### Personae

A **persona** is a name you write under. Texts are credited to personae. One user can have many.

| Property | Notes |
| --- | --- |
| Name | "self" is reserved for your default persona |
| Description | Optional |
| Picture | Optional, given as a web address. Without one, a silhouette in the persona's own colour is shown, which differs from theme to theme |
| Pseudonymous | Whether the persona hides whose it is. On for a new persona unless you turn it off |
| Tags | See [Tags](#tags) |

#### Self

Every user has a persona called **self**, their default. It is shown under the user's profile name, is never pseudonymous, and can't be deleted. Its description and picture can be changed.

#### Pseudonymity

Nothing shown to other users ties a **pseudonymous** persona to its user. A persona that isn't pseudonymous is shown as its user's.

#### Changing and deleting

A change to a persona needs the agreement of all its users. A persona can't be deleted if it is an author of a publication or palimpsest, or has renounced a text. When a persona is deleted it leaves its texts, and "self" takes its place where you would otherwise have no author persona.

The model allows a persona to be shared by several users, but the interface has no way yet to share one.

#### Authority personae

A real author (Plato, John Grisham, Bhikkhu Sujato) is an **authority persona**: its name is that author's exact name, and no two share one. Authority personae belong to **The Exegeezer**, the app's own superuser account (`execgeezer+the@gmail.com`), which is the app's official repository of texts. They have no user among their owners, so being an author of a text makes The Exegeezer neither its owner nor a party to what waits for its owners' agreement. They are made when a text with that author is first imported. On The Exegeezer's page they are listed with its other personae, and each one's own page names The Exegeezer as its user. Duplicates and ambiguity (two authors with one name, one author spelled two ways) are not yet handled.

### Users

A **user** is an account, signed into with an email address and password or with Google.

| Property | Notes |
| --- | --- |
| Name | Also the name of your "self" persona |
| Email address | Shown to other users only to your [correspondents](#correspondents) |
| About | Written in Markdown, or one of your own publications shown in its place |
| Member since | Date |

#### Following

You can **follow** a user or a persona. Following a user covers all their personae that aren't pseudonymous, including ones made later.

#### Correspondents

- **Correspondence:** you ask a user to correspond, and they accept or decline. Correspondents see each other's email address until either ends it. There is no messaging inside Exegeezer.

#### Groups

Forthcoming.

### Tags

A **tag** is a name put on a text or persona to say what it is about.

- There is one tag per name, shared by everyone. Capitals and different kinds of apostrophe don't make a different name.
- **Global tag sets** are provided with Exegeezer: Thema, and the Isis Bibliography's concepts and geography. Their tags are shown with the set's credit.
- Your **personal set** is simply every tag you have put on anything. You never choose whether a tag is global or personal.
- While you type, tags from the global sets are suggested. A new tag is made only by choosing **Create new tag**.
- A [linkage](#beadwork) in a beadwork can be tagged too, by those who may change the beadwork. Such a tag shows in the lists of tags, but the lists' counts leave linkages out.
- A tag a user made disappears once it is on nothing. Tags from global sets are never deleted.

### Collections

Not built yet. You will be able to follow collections and tag them.

### Anthologies

Not built yet. You will be able to follow anthologies, tag them and write commentaries on them.

### Translations

Forthcoming.

## 2. The interface

| Page | Menu button | What it is for |
| --- | --- | --- |
| [Superscript](#superscript) | Texts (superset sign) | Reading, writing and commenting on texts |
| [Profile](#profile) | Profile (ID card) | Your account, your work and your settings |
| [Community](#community) | Community (globe) | Finding and following other users and personae |
| [User and persona pages](#user-pages) | None: reached from names and cards | What another user or persona has made public |
| [Search](#search) | Search (binoculars) | Searching, sorting and filtering everything public |
| [Admin](#admin) | Admin (core) | Lists of everything, for administrators only |

### Common to every page

- **The menu column** runs down the right edge. Its foot holds the page buttons. Superscript puts its own tools at the top.
- **Tooltips:** hover over an icon to see its name.
- **Icons or words:** the [menu symbolism](#settings-tab) setting shows icons as icons, as their names, or both.
- **Tabs** on the Profile, Search and Admin pages are a row of icons:

  | Tab | Icon |
  | --- | --- |
  | Profile | ID card |
  | Users | Globe |
  | Texts | Scroll |
  | Commentaries | Speech bubble with lines |
  | Personae | Feather |
  | Tags | Number sign |
  | Requests | Envelope |
  | Circulation | Whirlwind |
  | Settings | Gear |

- **Editing in place:** where a value can be changed on your profile, click it. It saves when you leave the field, and Esc cancels.

### Signing in

Signed out, Superscript shows an example text, and **Sign In** sits under the page buttons. The other pages lead to the sign-in page.

- Sign in with an email address and password, or **Continue with Google**.
- To create an account, give a name, an email address and a password of at least 8 characters. A confirmation link is emailed to you; follow it, then sign in.
- A new account opens on its profile, with the name ready to be typed.

### Superscript

Superscript is the text viewer. It holds your open texts in tabs, and is where you write, import and comment on texts and make beadwork. It has [its own section](#3-the-text-viewer-superscript).

### Profile

The head of the page shows your name (click to change it) and **Sign out**. Its tabs follow. The Requests icon carries a count of what is waiting for your answer.

#### Profile tab

- **About:** click to edit. Either write in Markdown (with a preview), or choose one of your published, public texts to be shown in its place.
- Your email address, whether it is confirmed, when you joined, when your account last changed, how many texts you have, and your account ID.

#### Texts tab

Every text you own or edit, commentaries apart.

- **Create new text** opens an empty text in Superscript.
- **List view** shows each text's title, whether it has a commentary (⸖), tags, author, status, visibility and date of creation. **Icon view** shows each as a labelled icon.
- In the list, clicking a text you own opens its settings window: title, author, production status, publication time, visibility and tags, with its type and dates. Clicking a text you only edit, or any icon, opens the text in Superscript.
- Hovering over a row shows buttons to **delete** the text (where allowed: not a held one) and to **open it in the text editor** (Superscript).

#### Commentaries tab

Your commentaries, listed like texts, each with what it is on. In icon view, each also tells how many comments it holds. The list can be narrowed to your commentaries on a single text.

#### Personae tab

- Each persona is listed with its description, tags and date. "default" marks "self", and "in use" a persona that can't be deleted. Others can be deleted from their row.
- **Add new persona** asks for a name, an optional description, and whether it is pseudonymous.
- Clicking a persona opens its window: name, picture address, description, pseudonymity, tags and the texts it has authored.

#### Tags tab

Every tag you have used.

- Search by name. Filter by kind (global or personal), by set, and by how many things a tag is on. Click a column heading to sort.
- Click a number to show just the texts, commentaries or personae with that tag.
- Click a tag to open its window: its properties, what each global set says about it, and everything you have put it on.
- A personal tag that nobody else has used can be renamed there. If you give it another tag's name, you are asked whether to use that tag in its place.

#### Requests tab

- **Waiting for agreement:** proposed changes, invitations and requests to correspond. **Agree** or **Accept**, **Decline**, or **Withdraw** your own. Each change shows how many have agreed.
- **Renunciations:** those you have made, with **Undo** where it is possible.

#### Circulation tab

- **Circulated to you:** the private texts shared with you, and whether you may read or comment.
- **Your groups:** [forthcoming](#groups).

#### Settings tab

- **Appearance**, remembered on that device:
  - **Theme:** Taupe, Soft, Rose, Dark, Cyber or Fluorescent.
  - **Menu symbolism:** how icons appear.

    | Choice | What it shows |
    | --- | --- |
    | Iconographic | Icons, with their names as tooltips |
    | Text-based | Every icon's name in its place, across the site. The menu column widens, buttons that flip or cycle have a caret at each end, and items in a horizontal menu are separated by a dagger (†). Pictures such as maps, and the Xs that close or clear things, stay as they are |
    | Both | In menus and column headings, each icon followed by its name |
- **Change password**, for accounts that have one.

### Community

- **Search** for users and personae. Results can be seen as a list or as icons.
- Below are rows of cards, narrowed by any search. Drag a row, scroll it, or use its arrows.

| Row | Who is in it |
| --- | --- |
| Similarity | Not available yet |
| Republic of letters | Personae who have commented on your texts, and those on whose texts you have commented |
| Amiables | Users and personae you follow, and users who follow you or your personae |
| Correspondents | Users you correspond with, with their email address and **End correspondence** |
| Everyone | All users, oldest accounts first |

A card shows a name, a description, a count of published texts, how you are related, and a **follow** button. A persona followed because you follow its user is unfollowed by unfollowing the user.

### User pages

A **user's page** shows their picture, name, date of joining, description and About, their public texts, and their personae that aren't pseudonymous. From it you can **follow** them and **request correspondence** (click again to withdraw the request). Once it is accepted, their email address shows here.

A **persona's page** shows its picture, name, description and public texts, and whose it is unless it is pseudonymous. You can follow it. The page of a "self" persona leads to its user's page.

Hovering over a row in either page's list of public texts offers:

- **Write a commentary** on the text
- **Fork** it
- **Your commentaries on this**, if you have any
- **Mark as read** (the ❧ ornament), which stays showing once on and is seen only by you

### Search

Lists of what is public, each of which can be searched and filtered. Click a column heading to sort by it; a caret marks the sorted column. Nothing here changes anything.

| Tab | Lists | Clicking a row |
| --- | --- | --- |
| Users | Name, numbers of texts and commentaries, date of joining | Opens the user's page. A number lists those texts or commentaries |
| Texts | Public texts | Shows the text's details, with a button to open it |
| Commentaries | Public commentaries | The same |
| Personae | Personae | Shows the persona's details |
| Tags | Tags on public work | Opens the tag's window |
| Requests | Changes waiting for agreement, and renunciations | |

No private text and no email address appears. Texts written under a pseudonymous persona are never counted as anyone's.

### Admin

For administrators only. It holds the same lists as Search, including private texts (which can be opened only where the administrator could read them anyway), users' email addresses, roles and confirmation, and a Circulation tab for the texts in circulation. It changes nothing. Administrators also have an **Accounts** button for viewing the app as another user.

## 3. The text viewer (Superscript)

Superscript has four parts: a strip of **tabs** across the top, a **title bar** for the open text, the text itself, and the **menu column** at the right.

### Stringing and beading

There is an interface for each [kind of text](#the-two-kinds-of-text): **stringing** for linear texts and **beading** for non-linear ones. The button at the top of the menu column shows which you are in and switches between them. Since a text keeps its kind, switching goes to your most recent tab of the other kind, or to an empty tab.

| Interface | Shows a text as | Modes |
| --- | --- | --- |
| Stringing | [Linear](#linear-view), [Hierarchical](#hierarchical-view), [Cascading](#cascading-view) or [Tree](#tree-view) view | [Reading](#reading-mode), [Writing](#writing-mode), [Commenting](#commenting-mode) |
| Beading | A [board](#beading) in the text's tessellation | Reading, writing |

Stringing is in one **view** (how the text is laid out) and one **mode** (what you are doing with it) at any moment. Rally is [set aside for now](#rally).

[Front and back matter](#what-a-text-is-made-of) are left out of the views. Linear and Hierarchical views set them apart, in bars or small bubbles that open to be read.

### Tabs

- Up to **ten** texts can be open at once. The **+** opens an empty tab.
- A tab in italics isn't held in memory, and loads when opened.
- Each tab keeps its own view and its place in the text.
- Closing a tab leaves the text saved.
- Your open tabs return when you come back.

### The title bar

The title bar shows the title, the authors, and the buttons that apply to the whole text. Which appear depends on your [role](#roles) and the text's state.

| Button | What it does | Who sees it |
| --- | --- | --- |
| About this text | Shows the text's [head](#properties) | Everyone |
| Text settings | Changes its settings (editors **propose** changes) | Authors and editors |
| Fork text | Makes your own copy | Authors of a public text, unless burned |
| Delete text | Deletes it, or proposes to | Authors and editors, unless it is a publication, a palimpsest or held |
| Wipe clean | Erases its content | Authors, where the text can be changed and nothing is in public memory |
| Repress text | Recant, derecant, burn, renounce, or undo a renunciation (or request or propose these) | Where any of them applies to you |

A recanted or burned text is labelled as such. Changes that need others' [agreement](#agreement) wait for it.

**Text settings** holds the title, description, authors, editors, production status, publication time (when sealed), visibility, circulation (for private texts), commenting setting and tags. For a commentary, in place of status and visibility it has **Mark all public** and **Mark all private**.

### The menu column

In stringing, from the top:

| Button | What it does |
| --- | --- |
| Stringing | Switches to [beading](#beading) |
| Load text | Brings another text into this one. See [Importing](#importing) |
| Map | Opens the [Map](#the-map) |
| View | Opens a list of the views to choose from |
| View tools | Linear: **Zoom** and **Table of contents**. Cascading: **Explode**. Tree: **Layout**. Raw: **md**, **json** and **Table of contents** |
| Mode | Each press moves through reading, writing and commenting |
| Undo, Redo | In writing mode |
| Text appearance | In every view |

**Text appearance** adjusts font size, line spacing, kerning, side margins and (in Linear view) paragraph spacing. **Aa** sets each paragraph's first sentence apart while reading, and **↺** returns to how things were when you opened the text.

Your view, mode, view tools and appearance are remembered on that device.

#### When a mode is unavailable

| Situation | Mode |
| --- | --- |
| Signed out | Reading only |
| No text open | Writing only |
| The text can't be changed (not yours to edit, sealed, a publication or a palimpsest) | Reading or commenting |

### Beginning a text

In stringing, an empty tab offers two buttons:

- **Seed a text or commentary:** begin **a fresh text** by choosing its first heading level, or **seed from an existing text**: a file on your computer, one of your texts, or an open library.
- **Load a text:** open one of your linear texts.

A new text asks for a **name** and **visibility** before it is first saved. "From Other Exegeezers" appears among the sources but doesn't do anything yet.

### Importing

**Load text** offers these sources:

| Source | Notes |
| --- | --- |
| Browse Computer | Text, Markdown, XML and Word (`.docx`) files |
| From Your Texts | Brings in a public text's body only |
| From Open Libraries | Internet Archive, Wikisource, PoetryDB, Wikibooks, Federal Register, eCFR, PubMed, DevDocs, Markdown documentation sites, and two tabletop role-playing games: Cairn (its adventures, Warden's Guide, rules and monsters) and Ironsworn (Ironsworn, Delve, Starforged and Sundered Isles, one collection at a time, from Datasworn). Several sources can be searched at once, and several results imported as one text. Every source, and every search result, links to the source's own page on how its texts may be used (its terms, copyright page or licence), or says that it publishes none. Other libraries are listed with instructions for fetching from them yourself |

Each line of an imported file becomes a paragraph, and Markdown headings become sections. A fenced code block stays whole.

Before importing you see a **preview**, where you can:

- mark top-level sections as **front matter** or **back matter**;
- **keep an original copy** (of a file or library text), saved among your texts as `ORIGINAL--` followed by the name;
- **inject** the text: **Prepend**, **Append** or **Replace**. Replacing with a file or library text starts a new text.

#### Characters in imported texts

Importing a file or a library text (and previewing one) asks whether it has characters. On yes, the speakers are read from the labels on its speeches: a bold name, a name and colon, a capitalised name and full stop, or a short name on a line of its own ("Soc."). A character is made for each, belonging to your default persona, each speech is given to its speaker, and the label stays at the start of the speech. Speakers are not guessed from the sense of the words, so quoted speech in a novel is not found. A preview that is discarded takes its characters with it. The first import of a text also gives [The Exegeezer's copy](#authors-of-imported-texts) its characters: its own set, with the same names and speeches, so later changes to the importer's do not touch it.

Where an imported text came from, and its rights, are saved with it and shown under **About this text**.

#### Authors of imported texts

A text imported from an open library starts with the [authority personae](#authority-personae) of the authors its source names (exactly as the source writes them; several are separated by a semicolon) as its authors, in place of your "self". They can be removed in the text's settings, and your own personae added. The text is still yours. The first time anyone imports a text (the same source and identifier), a copy of it, by the same authority personae, is also saved under **The Exegeezer**, published and public, credited to it wherever texts are listed with their users; later imports of it leave that copy alone. A previewed text gets both when it is claimed. Once The Exegeezer holds a copy of a text, anyone who later imports or previews it is **served that copy** (and told so) and it is not fetched from the source again; a copy of several texts strung together serves none of them singly. Searching a library still asks the library. A text whose source names no author keeps your own persona.

#### ShareAlike licences

A work under a Creative Commons ShareAlike licence (CC BY-SA, or CC BY-NC-SA) may be adapted only if what is made from it is offered under the same licence. So a text it comes into carries that licence, version 4.0, and keeps it; so do its forks and any beadwork a paragraph of it is copied into. Before that happens the user is told what the licence will be and why the law requires it, and may go back. A text can't carry both: bringing a CC BY-NC-SA work into a CC BY-SA text, or the reverse, is refused. A public-domain work is never one, though Wikisource calls its transcriptions CC BY-SA. Holding a text as a bubble bead copies none of it, so it gives the beadwork no licence.

### The Map

A diagram of the text's sections as a tree running left to right (the levels go across, and each section's contents run down in the order of the text), each section sized by how much text it holds. Drag to move it and scroll to zoom. Point at a section to see its name. Outside writing mode, click a section to go there.

In **writing mode** the Map also edits:

- It shows paragraphs, singly or gathered in stacks (double-click to spread or gather), with a preview beside the map (each takes half the width).
- Drag paragraphs and sections to move or join them. Shift-click or Cmd/Ctrl-click chooses several.
- Choose one paragraph and **Split paragraph** cuts it in two: the button becomes an inert "Select breakpoint" while a big flashing cursor is placed in the paragraph in the preview (click in it, or press an arrow key: up or left starts at the beginning, down or right at the end; then the arrows move it), then **Split here** cuts it. Escape gives up. The same split is in the hover menu (scissors) of a paragraph in the linear, hierarchical and cascading views.
- Mark a top-level section as front or back matter (shown in yellow here).
- Undo and redo. Closing the Map keeps the changes and starts the undo history afresh.

### Reading mode

The default. The text is shown without editing tools, with each paragraph's first sentence set apart unless you turn that off. Double-clicking a paragraph (where you may edit) switches to writing mode.

### Writing mode

For authors and editors, on texts that can be changed.

- **Saving is automatic**, shortly after you stop. If the text has been changed elsewhere, a bar under the tabs says your changes weren't saved and offers **Load the saved version**.
- **Editing in place:** click a paragraph in Linear view, or double-click it in Hierarchical or Cascading view.
- **While typing:** Enter finishes the paragraph and asks whether to begin a paragraph or a section. Cmd/Ctrl+Enter finishes without beginning another. Esc cancels. A new item left empty is removed.
- **Paragraphs must be inside sections.**
- **Delete** a paragraph, a section alone (its contents move into the section above), or a section with everything in it. You are asked to confirm.
- **Move** things by dragging. Dropping onto an item of the same kind joins the two.
- **Add** at the space between items: an empty paragraph, or (in Linear and Hierarchical views) loaded text.
- **Expand** (Linear and Hierarchical) opens an item in a window: title, body and description, and its position in the text, which can be retyped to move it.
- **Undo** and **redo:** the menu buttons, Cmd/Ctrl+Z, and Shift+Cmd/Ctrl+Z or Ctrl+Y.

Comments in public memory can't be changed.

### Commenting mode

Available in Linear, Hierarchical and Cascading views, where you [may comment](#who-may-comment).

- Click a paragraph to comment on it. To comment on a whole section, click its heading in Linear view; in Hierarchical and Cascading views, where a click opens a section, use its comment button.
- Cmd-click (Ctrl-click) picks several paragraphs or sections; Shift-click picks a range. Then press **Comment** in the title bar. Esc clears the picks.
- A new comment has a **Public** box, off to begin with.
- **Enter** posts it, as does Esc or clicking elsewhere. Shift+Enter makes a new line. Left empty, it is dropped.
- Click one of your comments to edit it; emptying it deletes it. Point at it to find its delete button, or mark it public or private. Making a comment public on a published text is for good, and you are asked first.
- Comments appear beside what they are about: in a column in Linear view (which can be flipped to either side), under bubbles in Hierarchical view, and above or to the left of them in Cascading view.

### Linear view

The whole text as one scrolling page.

- Two overview columns at the right. The first is a **miniature of the text** with a marker on what is showing; click or drag to scroll. The second shows **every section as a coloured block**, a column for each heading level; click to jump.
- Buttons jump to the top and bottom.
- **Zoom** has six steps.
- Arrow Up and Down move through the text.

### Hierarchical view

Sections are bubbles side by side in a row. Opening one shows its contents in a row beneath it, in the section's colour.

- The bottom row takes the spare height. Clicking a paragraph in a higher row closes the open section beside it.
- A **map along the bottom** shows every section as a coloured block, a lane for each level. Click to open it.
- Arrow keys move between bubbles, and Enter opens one.

### Cascading view

Every bubble is the same size on one grid. The top level is a row; opening a section lays its contents out at right angles to it, so the text cascades down and to the right.

- One section per level is open at a time. A button collapses back to the first level.
- **Zoom** with the buttons, or Cmd/Ctrl and the scroll wheel.
- **Explode** opens every section at once, zoomed out, showing only colours.
- **Expand** opens a paragraph in a reading window; the arrow keys step through paragraphs.
- In writing mode, a paragraph has buttons to edit its title, description and text, and to delete it; a section has its settings (its title) and delete. A **+** between bubbles adds a paragraph or section.

### Tree view

A picture of the text's structure: its sections branching from the text, and their paragraphs as leaves, coloured as in the other views and sized (where a layout has sizes) by their words. Labels grow a little with each level up the hierarchy, from paragraphs (the smallest) to the text's title, and are never covered by anything else drawn. The **Layout** button under the view button shows the layout in use; pressing it lists them all:

- **Cluster tree** (the first shown): a tree with each level in its own column.
- **Zoomable icicle**: nested bars, the sections down the left (the text itself isn't shown). Click a section to zoom into it, and click it again to zoom back out; a folded section unfolds when clicked.
- **Cascaded treemap**: each section a card laid on its parent, holding its paragraphs.
- **Tangled tree**: a column for each level, with lines bundled from each section to what it holds.
- **Indented tree**: an outline, the only layout that counts each line's words and paragraphs, in columns on the right, each count followed by a column of its share: a section's share of the whole text, a paragraph's share of its section. The shares are coloured in the theme's accent, paler for smaller ones, each weighed against its siblings (the sections, paragraph bundles and paragraphs that share its parent), so the largest among them is always full colour.

Click a section to fold or unfold it (in the icicle, see above). In the tangled, indented and cluster trees, each run of paragraphs side by side in a section is gathered into one node ("3 paragraphs"), closed at first: click it to open or close it. **Collapse all** and **Expand all**, in the bottom right corner, fold everything down to the top-level sections or open every section and paragraph. What is opened or folded stays so when you change layouts.

Click a paragraph to select it in place of any other; Cmd-click (Ctrl-click on Windows and Linux) adds it to the selection, or lets it go. While anything is selected, everything else fades: only the selected paragraphs stay bright, with the sections (and bundles) that hold them and the lines down to them, drawn in their sections' colours. Selected paragraphs are read, in the text's order and as bare text under breadcrumbs of the sections they are in, in a paragraph viewer that slides out at the right (a quarter of the pane), the picture shrinking beside it; its **×** lets them all go. Hovering over a part names it and the sections it is in. In writing mode a click on a section selects it as well as folding or unfolding it (in the icicle, zooming), and the paragraph viewer shows every editable field of what is selected: a paragraph's body first, then its title and description; a section's title; then, for either, its position indices (original, paragraph, section and hierarchical), which are linked, so changing one moves the item and the rest follow. Each field reads as it is shown; clicking it edits it in place, and leaving it (or Enter; Cmd/Ctrl+Enter in the body and description) saves, Escape leaves it unchanged. Nothing is commented on in Tree view.

### Beading

An empty tab in beading offers **Seed a beadwork** (choose its tessellation, by its polygon, then name it and set its visibility) and **Load a beadwork**.

The title bar shows the beadwork's polygon, and the same whole-text buttons as any text. The menu column has the [**Map**](#the-beadwork-map), **Zoom in**, **Zoom out**, **Show every bead** and the mode button.

On the board:

- **Drag** to move over it. **Scroll** to move, or with Cmd/Ctrl to zoom.
- Every bead shows its tile's [axis label](#beadwork). In writing mode so do the outlined empty places, and the empty place you point at or drag a bead over.
- **Click a bead** to open it. In reading mode it can only be read.
- Each region colours the grid cell under each of its beads' tiles (the whole place, so its colour shows round the tile's edge and at its shaved corners, and faintly tints the tile). A bead in several regions has its cell striped in their colours, and a bead in none has none. Regions needn't be contiguous, so nothing is drawn between their beads. The [Map](#the-beadwork-map) shows exactly which beads each holds.
- A text bubble's **Open in a new tab** button (point at the bubble, or open it) opens its text in Superscript.
- In writing mode:
  - **Click an empty place**, then choose a new paragraph, **Load a paragraph from Exegeezer**, or a text bubble. A board with no beads takes one only at the dashed outline in the middle. After that any empty place will do, and the outlines mark those next to beads.
  - A new paragraph opens to be written. Its fields save as you leave them, Esc puts a field back, and a paragraph left empty is removed.
  - [Loading a paragraph](#loading-a-paragraph) is described below.
  - A **text bubble** is chosen from the texts you may read, searched by title.
  - **Drag a bead** to another empty place. If that breaks linkages you are asked first.
  - Point at a bead to **remove** it.
  - Click the **+** on a shared side to link two beads: a row of buttons takes its place, one for each direction (none, either way, or both). Choosing one makes the linkage and opens it, to be given a title and the rest. Clicking elsewhere, or Escape, closes the row.
- A **linkage** shows as a coloured circle on the shared side, with an arrow in it if it has a direction. Click it to read or change it, or to break it.

Changes are saved as you make them. There is no undo in beading yet.

#### The beadwork Map

The board in miniature: each bead filled with its region's colour, striped if it is in several, beside the list of regions. Drag to move it and scroll to zoom. Point at a bead to see its name and regions, or at a region in the list to set its beads apart. Click a region to read its title and description.

Outside writing mode, click a bead to go to it on the board.

In **writing mode** regions are made and changed here:

- **New region** (the **+**) makes an empty one, with the cursor in its title.
- With a region chosen, click its title or description to change it in place (leaving the field saves it, Esc puts it back), pick a colour or **Auto**, or delete it. Deleting a region keeps its beads.
- With a region chosen, **click a bead** to put it in the region or take it out. Click the region again to let it go.
- With no region chosen, click a bead to see its words and tick the regions it is in.

#### Loading a paragraph

Search for a public linear text by title and choose it. Its **map** and its words are then side by side:

- On the map, click a section to go to it, a stack to spread it into its paragraphs, and a paragraph to choose it.
- In the text, click a paragraph to choose it.
- **Seed a bead** puts a copy of the chosen paragraph in the empty place. One is loaded at a time.

The next time, the window opens at the text and place you last loaded from (remembered on that device). **Another text** goes back to the search. Front and back matter play no part here.

### Rally

Rally, reading and composing against the clock, is not offered for now. It is to return as a game of its own.
