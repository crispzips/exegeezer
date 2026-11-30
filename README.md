# Exegeezer

Exegeezer is a web app for structural reading and composition.

1. [Entities](#1-entities): what there is, and the properties and states of each
2. [The interface](#2-the-interface): the pages, what each shows and what you can do there
3. [The text viewer (Superscript)](#3-the-text-viewer-superscript): its modes, views and tools

## 1. Entities

| Entity | What it is | Available |
| --- | --- | --- |
| [Text](#texts) | A piece of writing, arranged in sections and paragraphs | Yes |
| [Commentary](#commentaries-and-comments) | A text about another text, holding your comments on it | Yes |
| [Persona](#personae) | A name you write under | Yes |
| [Collection](#collections) | | Forthcoming |
| [Anthology](#anthologies) | | Forthcoming |
| [Translation](#translations) | | Forthcoming |

Personae, texts and commentaries also depend on [users](#users) and [tags](#tags).

### Texts

#### What a text is made of

- **Paragraphs** hold the words. Each may also have a short title and a longer description.
- **Sections** are headings, at levels 1 to 6. A section runs until the next heading of the same or a higher level, so sections nest. When writing, every paragraph must be inside a section.
- **Front matter and back matter** are top-level sections marked as such (a title page, a bibliography, appendices). They stay in the text, but the views and their overview maps leave them out, so they don't count in section colours, sizes or numbering.

A paragraph or section is content in its own right and can appear in more than one text. A publication, a palimpsest and a sealed text keep their words unchanged even where another text shares them.

#### Properties

| Property | Notes |
| --- | --- |
| Title | Required |
| Description | Optional |
| Type | Original text or commentary |
| Authors | One or more personae, in order. A new text is by your "self" persona |
| Editors | Personae invited to change the words |
| Renunciations | The record of authors who have [renounced](#renouncing-authorship) the text |
| Production status | How far along the text is. See [below](#production-status) |
| Publication time | Sealed texts only |
| Visibility | **Private** or **public**, chosen when the text is created |
| Circulation | Who a private text is shared with, and whether they may read or comment |
| Commenting | Who may [comment](#who-may-comment) |
| Tags | See [Tags](#tags) |
| Rally type | Recorded when a text's first [rally](#rally-view) is run. "Compose" is the only type in use so far |
| Imported details | For imported text: its source, author, publisher, licence, rights and the like |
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
- **Circulating** shares a private text with chosen users, or with groups you have made, to **read** or to **comment**. Circulation never lets anyone edit, and it lasts only while the text is private.

#### Sealed texts

Sealing sets a text to publish itself. It applies only to texts not yet published.

- You give a publication time still to come. When it arrives, the text becomes **published**, and **public** if it wasn't.
- Nobody can edit a sealed text, authors and editors included: its words, title and description are fixed, and it can't be wiped clean.
- Sealing can't be undone.
- The publication time can be brought forward but not put off, and a public sealed text can be published straight away.
- A sealed text can be deleted. Its visibility, circulation, commenting setting, authors, editors and tags can still change.
- Commenting stays open, and commentaries on a sealed text can still be edited.

#### Publications

A **publication** is a text that is both public and published.

- Its words, title, description, authors, status and visibility are fixed. Only its commenting setting and tags can change.
- It is never deleted. It can only be [repressed](#repression), or [renounced](#renouncing-authorship) by one of its co-authors.

#### Repression

- **Recanting** hides a publication's words from the public. Authors and editors still see them. The head and tail stay public. A recanted text can be **derecanted**, which publishes it again.
- **Burning** destroys the words of a publication or recanted text for good, including headings and paragraph titles and descriptions. The empty places remain, so that comments stay attached. The head and tail remain. Only that one text is burned: words another text also uses stay in the other text.

A recanted or burned public text is a **palimpsest**. It can't be edited or deleted, and takes no new comments.

#### Renouncing authorship

On a co-authored text, an author persona can leave by **renouncing** it. The renunciation stays on record. An ordinary renunciation can be undone. A renunciation **with extreme prejudice** never can. A persona that has renounced a text returns only by undoing the renunciation.

#### Deleting, wiping and forking

- **Deleting** is for texts that aren't publications or palimpsests. It destroys the words, the head, and every commentary on the text. It can't be undone.
- **Wiping clean** erases a text's content and keeps the text and its settings. Publications, palimpsests and sealed texts can't be wiped, nor can a commentary holding comments in [public memory](#public-memory).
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

### Users

A **user** is an account, signed into with an email address and password or with Google.

| Property | Notes |
| --- | --- |
| Name | Also the name of your "self" persona |
| Email address | Shown to other users only to your [correspondents](#correspondents-and-groups) |
| About | Written in Markdown, or one of your own publications shown in its place |
| Member since | Date |

#### Following

You can **follow** a user or a persona. Following a user covers all their personae that aren't pseudonymous, including ones made later.

#### Correspondents and groups

- **Correspondence:** you ask a user to correspond, and they accept or decline. Correspondents see each other's email address until either ends it. There is no messaging inside Exegeezer.
- **Groups:** your own named lists of users, for circulating texts. Their names and members are also listed on the [Search](#search) page.

### Tags

A **tag** is a name put on a text or persona to say what it is about.

- There is one tag per name, shared by everyone. Capitals and different kinds of apostrophe don't make a different name.
- **Global tag sets** are provided with Exegeezer: Thema, and the Isis Bibliography's concepts and geography. Their tags are shown with the set's credit.
- Your **personal set** is simply every tag you have put on anything. You never choose whether a tag is global or personal.
- While you type, tags from the global sets are suggested. A new tag is made only by choosing **Create new tag**.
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

Superscript is the text viewer. It holds your open texts in tabs, shows them in several views, and is where you write, import and comment on texts. It has [its own section](#3-the-text-viewer-superscript).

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
- Hovering over a row shows buttons to **delete** the text (where allowed) and to **open it in the text editor** (Superscript).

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
- **Your groups:** create a group, add and remove members, and delete it. Deleting a group ends the sharing that went through it.

#### Settings tab

- **Appearance:** six themes (Taupe, Soft, Rose, Dark, Cyber and Fluorescent), remembered on that device.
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
| Circulation | Users' groups and their members | |

No private text and no email address appears. Texts written under a pseudonymous persona are never counted as anyone's.

### Admin

For administrators only. It holds the same lists as Search, including private texts (which can be opened only where the administrator could read them anyway), users' email addresses, roles and confirmation, and the texts in circulation. It changes nothing. Administrators also have an **Accounts** button for viewing the app as another user.

## 3. The text viewer (Superscript)

Superscript has four parts: a strip of **tabs** across the top, a **title bar** for the open text, the **view** itself, and the **menu column** at the right.

At any moment it is in one **view** (how the text is laid out) and one **mode** (what you are doing with it).

| Views | Modes |
| --- | --- |
| [Linear](#linear-view), [Hierarchical](#hierarchical-view), [Cascading](#cascading-view), [Rally](#rally-view) | [Reading](#reading-mode), [Writing](#writing-mode), [Commenting](#commenting-mode) |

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
| Fork text | Makes your own copy | Authors, unless burned |
| Delete text | Deletes it, or proposes to | Authors and editors, unless it is a publication or palimpsest |
| Wipe clean | Erases its content | Authors, where the text can be changed and nothing is in public memory |
| Repress text | Recant, derecant, burn, renounce, or undo a renunciation (or request or propose these) | Where any of them applies to you |

A recanted or burned text is labelled as such. Changes that need others' [agreement](#agreement) wait for it.

**Text settings** holds the title, description, authors, editors, production status, publication time (when sealed), visibility, circulation (for private texts), commenting setting and tags. For a commentary, in place of status and visibility it has **Mark all public** and **Mark all private**.

### The menu column

From the top:

| Button | What it does |
| --- | --- |
| Load text | Brings another text into this one. See [Importing](#importing) |
| Map | Opens the [Map](#the-map) |
| View | Each press moves to the next view |
| View tools | Linear: **Zoom**. Cascading: **Explode**. Rally (not while commenting): **setup**, **text size**, **speed** and, while reading, **Aa** |
| Mode | Each press moves through reading, writing and commenting |
| Undo, Redo | In writing mode |
| Text appearance | In every view but Rally |

**Text appearance** adjusts font size, line spacing, kerning, side margins and (in Linear view) paragraph spacing. **Aa** sets each paragraph's first sentence apart while reading, and **↺** returns to how things were when you opened the text.

Your view, mode, view tools and appearance are remembered on that device.

#### When a mode is unavailable

| Situation | Mode |
| --- | --- |
| Signed out | Reading only |
| No text open | Writing only |
| The text can't be changed (not yours to edit, sealed, a publication or a palimpsest) | Reading or commenting |

### Beginning a text

An empty tab offers two buttons:

- **Seed a text or commentary:** begin **a fresh text** by choosing its first heading level, or **seed from an existing text**: a file on your computer, one of your texts, or an open library.
- **Load a text:** open one of your texts.

A new text asks for a **name** and **visibility** before it is first saved. "From Other Exegeezers" appears among the sources but doesn't do anything yet.

### Importing

**Load text** offers these sources:

| Source | Notes |
| --- | --- |
| Browse Computer | Text, Markdown, XML and Word (`.docx`) files |
| From Your Texts | Brings in the text's body only |
| From Open Libraries | Internet Archive, Wikisource, PoetryDB, Wikibooks, Federal Register, eCFR, PubMed, DevDocs and Markdown documentation sites. Several sources can be searched at once, and several results imported as one text. Other libraries are listed with instructions for fetching from them yourself |

Each line of an imported file becomes a paragraph, and Markdown headings become sections. A fenced code block stays whole.

Before importing you see a **preview**, where you can:

- mark top-level sections as **front matter** or **back matter**;
- **keep an original copy** (of a file or library text), saved among your texts as `ORIGINAL--` followed by the name;
- **inject** the text: **Prepend**, **Append** or **Replace**. Replacing with a file or library text starts a new text.

Where an imported text came from, and its rights, are saved with it and shown under **About this text**.

### The Map

A diagram of the text's sections as a tree, each sized by how much text it holds. Drag to move it and scroll to zoom. Point at a section to see its name. Outside writing mode, click a section to go there.

In **writing mode** the Map also edits:

- It shows paragraphs, singly or gathered in stacks (double-click to spread or gather), with a preview beside the map.
- Drag paragraphs and sections to move or join them. Shift-click or Cmd/Ctrl-click chooses several.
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

### Rally view

Reading and composing against the clock. A rally has a **setup** (text size and speed, with a preview) and begins with **Rally on!** In writing mode an open text begins at once, and in reading mode a text that has had a rally before begins paused. Commenting isn't available in this view yet.

**Reading rally.** One paragraph or heading at a time in the middle, the one before and after faded. Each stays for as long as its words take at your speed (ten speeds, from 30 to 600 words a minute). Images and footnote marks are left out.

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left, Right | Slower, faster |
| Up, Down | Previous, next |

There are buttons for previous, play or pause, and next too.

**Writing rally** (compose). On the left, a one-line field; on the right, the text laid out as in Cascading view, with a cursor showing where the next thing will go.

- **Enter** adds the line at the cursor. So does the clock running out, and the speed sets how long it gives.
- A line beginning with `#` signs makes a section of that level; anything else is a paragraph.
- Arrow keys, or a click in a gap, move the cursor.
- A button plays or pauses the clock.
- Starting a rally with no text open creates one.
