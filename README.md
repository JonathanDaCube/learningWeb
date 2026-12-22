# learningWeb
Answer some questions every day.

## Leaderboard

The leaderboard ranks signed-in users by correct answers for the current Hong Kong time (UTC+8) day or Monday–Sunday week. Average score is the mean quiz percentage for that period; daily and weekly streaks count consecutive completed days or weeks, including the previous day or week if the current one is not yet complete. Existing scores retain their recorded dates.

Account settings let users choose a username, form (S1-S6), class (A-E), class number (1-40), and whether their scores appear on the leaderboard. The username defaults to the Google display name; existing signup profile values are retained. The form, class and class number are optional. Scores remain visible by default for existing users. Opting out atomically removes the public leaderboard entry while retaining private history; opting back in republishes cloud history. Settings are available on the quiz and leaderboard pages.

On sign-in and after a cloud score is saved, the app publishes the username, optional form and class, and score totals to `leaderboard/{uid}`. Answers, email and class number are not published. Signed-in users can read these summaries and filter by form or class; users without a form or class appear only in the applicable broader views. Local-only scores are not published. Client-written scores are not protected against manipulation by their owner.

## Realtime Database rules

`firebase.json` and `.firebaserc` configure the Firebase CLI for the existing `learning-website-b66a9` project. `database.rules.json` allows users to read and write only their own profile and score history, lets signed-in users read the leaderboard, and limits leaderboard writes to the owner's username, form, class and score totals. It prevents publishing when the owner has opted out. Other paths are denied. These rules do not prevent users from changing their own scores. Deploy the updated rules before releasing this feature: older rules reject the new form and class fields and do not prevent an older client from republishing an opted-out user's scores.

Before deploying, compare this file with the currently deployed rules and merge any additional permissions your project needs. Deploying replaces the database's existing rules and can break other clients or paths. With the [Firebase CLI](https://firebase.google.com/docs/cli) installed and an account authorized for the project, run:

```sh
firebase login
firebase deploy --only database
```

The rules are not deployed automatically. The existing signup code stores a password in the profile; these rules restrict profile access, but plaintext passwords should not be stored in the database.

## Daily quizzes

Quizzes live under `quizzes/{quizId}` in Realtime Database; `quiz-seed.json` contains 23 quizzes with ten questions each, written for approximately Hong Kong Secondary 2 level. The bank includes reading comprehension, vocabulary and true/false/not-given questions, with emphasis on inference, interpretation and use of evidence. Each quiz needs `traditional` and `simplified` versions with matching question and choice order and zero-based answer indexes. The app selects and shuffles up to five questions deterministically from the quiz ID and Hong Kong date, so every visitor sees the same questions in the same order that day. Add more quizzes to the seed file or use the Firebase console. Do not edit or delete a quiz while it is in use, since daily selections reference its ID.

After reviewing and deploying the rules, an authorized administrator can import the seed without replacing unrelated quiz IDs:

```sh
firebase database:update /quizzes quiz-seed.json
```

This overwrites any existing quiz with the same ID. Do not import replacements while a daily quiz is in use: the stored daily selection refers to the quiz ID, not a content version, so visitors could otherwise receive different questions on the same day. Existing score history is not changed. The first signed-in visitor of each Hong Kong day randomly selects a valid quiz; a transaction stores its ID under `dailyQuizzes/{YYYY-MM-DD}` so concurrent visitors see the same passage. A new day starts at midnight in Hong Kong (UTC+8); an open quiz must be reloaded after the date changes. At least one quiz must be imported before the page can load. A single quiz will naturally repeat every day. Clients can read answers and create a daily selection, so this is not tamper-proof; trusted server-side selection and grading would be needed for competitive use. Dates use the visitor's device clock.
