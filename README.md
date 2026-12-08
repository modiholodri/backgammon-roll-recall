# Backgammon Roll Recall

Play matches against GNU Backgammon (further on only referred to as GNU), analyze your matches, extract your mistakes and learn from them.
You’ll face these critical moments repeatedly until you master them...

Blunders progress one level up each time you answer within the limit (Accepted Lost Equity). 
If you lose more equity than accepted, the blunder goes one level down.
You can select either to get the blunders with the lowest level or the highest PR first.
Once you master a blunder it will be asked less frequent.

Before you start Adjust the GNU Settings. Instructions can be found at the end of this ReadMe.

### Basic Preparation

The basic process to prepare BG Roll Recall on your mobile phone is as follows:

- Play a Match in GNU
- Analyze the Match with GNU
- Export the Match from GNU
- Extract Blunders in BG Roll Recall
- Export Blunders from BG Roll Recall
- Import Blunders in BG Roll Recall
- Digest Blunders in BG Roll Recall

Headings including a 💻 should be performed on a computer and headings including a 📱on the mobile phone.

##### 💻 Play a Match in GNU

Click on New in GNU Backgammon and select the options according to your match preferences. 
For tips and tricks how to play against GNU read the GNU User Manual.


##### 💻 Analyze the Match with GNU

In GUN Backgammon in the menu go to Analyze - Analyze Match or Session. 
It'll take a minute or two until GNU did it's calculations.


##### 💻 Export the Match from GNU

After the match has been analyzed click on **Save** in GNU Backgammon. 
You can leave the default name as it is but select HTML as file format.


##### 💻 Extract Blunders in BG Roll Recall

In the Blunder Store in BG Roll Recall, click the **Extract** button and select all the analysis files from which you want to extract the blunders. 
Multiple files can be selected at once. BG Roll Recall extracts the blunders only once.

##### 💻 Export Blunders from BG Roll Recall

In the Blunder Store in BG Roll Recall, click the **Export** button and save the blunder file, so that it can be imported in the mobile phone.
Send the blunders to your mobile phone via Telegram or a similar app.

##### 📱 Import Blunders in BG Roll Recall

In Telegram, save the blunders from you Telegram message to your phone.
In the Blunder Store in BG Roll Recall, click the **Import** button and select the saved file. 

##### 📱 Digest Blunders in BG Roll Recall

Extracted checker-play mistakes and cube decisions are converted into question/answer situations.
Checker-play questions contain up to five moves; cube decisions have four action choices.
To answer a question just select a move from the available options by clicking on it.

### Digesting Blunders

Basic operation to digest (learn from) your blunders includes...
- Click on an Option to answer the question.
- Click on the board or the move Info to go to the next question.
- Click on the Recycle Bin 🗑️ to delete the question.
- Click on the Recycle icon ♻️ to show the answers without answering the question.

Optionally you can...
- Click on Roll Recall to toggle full screen mode.
- Click on the Ego-Bruising Scale to show/hide additional information like the Performance Rating, the Error Rate, the Question Level and the Times Asked.

More information is shown...

<img width="455" height="87" alt="image" src="https://github.com/user-attachments/assets/9c5dfb75-440f-4890-b128-217ccd307989" />

The detailed information shown for each move is the same as in GNU.

<img width="444" height="120" alt="image" src="https://github.com/user-attachments/assets/193102b1-e4cb-4875-9dfa-5cd8a7c85f29" />

The Chances are the Winning Chances, but arranged a little bit differently.

- Win Match - Lose Match
- Win Gammon - Lose Gammon
- Win Backgammon - Lose Backgammon

### Statistics

Shows basic statistics concerning your blunders. 
Click on the Statistics heading to refresh the statistics.
The Statistics section shows blunder counts by level, plus the total number of questions asked and the average blunder level.

- **Blunder Level** starts at 0 and changes after an answer. A lost-equity value below the **Accepted Lost Equity** threshold moves the blunder one level up; a value at or above the threshold moves it one level down, with Level 0 as the minimum.
- **Times Asked** counts how many times a blunder has been answered.
- **Total Asked** is the sum of Times Asked across all blunders.
- **Average Level** is the sum of all blunder levels divided by the number of blunders.
- **Average Lost Equity** is the sum of lost equity across answered blunders divided by Times Asked. This is the value used for the performance metrics.
- **PR (Performance Rating)** is Average Lost Equity multiplied by 500.
- **ER (Error Rate)** is Average Lost Equity multiplied by 1000.
- **Ego-Bruising Scale** describes Average Lost Equity by the following ranges:

| Ego-Bruising Scale | Average Lost Equity |
|---|---:|
| Supernatural | ≤ 0.002 |
| World Class | > 0.002 and ≤ 0.005 |
| Expert | > 0.005 and ≤ 0.008 |
| Advanced | > 0.008 and ≤ 0.012 |
| Intermediate | > 0.012 and ≤ 0.018 |
| Hobbyist | > 0.018 and ≤ 0.026 |
| Beginner | > 0.026 and ≤ 0.035 |
| Awful | > 0.035 |

The PR, ER and Ego-Bruising Scale are shown as **Unrated** until at least one blunder has been answered.

##### Heat Map

The Heat Map summarizes move data from the Blunder Store on a separate board. Choose what the bars represent from the Heat Map selector:

- **Missed Checker: Where a checker has been missed** shows the starting points of analyzed moves, weighted by lost equity and how often the position was asked.
- **Should Have Put: Where a checker should have been put** shows the destination points of each position's best move, weighted by how often the position was asked.
- **Lost Equity: Where the most equity has been lost** shows the destination points of analyzed moves, weighted by lost equity and how often the position was asked.
- **Frequent Mistakes: Most frequent mistake** counts losing moves equally, regardless of lost equity, weighted by how often the position was asked. Best moves are excluded.
- **Best Move Destinations: Best-move destinations across blunders** shows the destination points of each position's best move, counted once per position regardless of how often it was asked.

Positions that have not yet been asked are counted as one attempt in modes weighted by asks. Red bars indicate mistakes; green bars indicate best or non-losing moves.

### Blunder Store

The Blunder Store is used  manage your blunders. 

- **Import** reads blunders stored as JSON file.
- **Extract** gets checker-play blunders and cube positions adjacent to No Double-to-Double transitions from a GNU analysis HTML file.
- **Export** exports the blunders in the Blunder Store as JSON file.
- **Export Positions** exports each unique PositionID/MatchID pair as `PositionID:MatchID` in a text file. The default filename is `positions.txt`.
- **Download Sample Blunders** fetches the bundled sample blunders into the Blunder Store.
- Select **Reset performance on import/export** to reset the level, times asked, and total lost equity for imported or exported blunders. This does not change the saved data when exporting.
- **Delete All** deletes all blunders in the Blunder Store.

### Settings

In the Settings you can adjust the equity values to your skills level.

- **Challenge Order** selects whether challenges are ordered by Level or by Blunder Performance. Performance order shows unasked blunders first, then sorts by average lost equity per attempt from highest to lowest.
- **Accepted Lost Equity** Mistakes with less lost equity are not extracted from the HTML analysis.
  If an option with less lost equity is selected it is counted as passed.
- **Doubtful Lost Equity** is used to indicate the severity of the mistake and shown in yellow color.
- **Pretty Bad Lost Equity** is used to indicate the severity of the mistake and shown in red color.
- **Very Bad Lost Equity** is used to indicate the severity of the mistake and shown in magenta color.

You can select a dark, light or system theme.
The board background stays black in every theme; Moss, Walnut and Ocean themes change the points and checker colors.

### Tip of the Day

Shows useful stuff concerning Backgammon. Click on the Tip of the Day heading to show the next tip.

### Adjust the GNU Settings

The GNU Settings have to be adjusted only once.

###### GNU Player Settings

Use Player 1 in GNU for all matches. Fill in your Player name in the GNU Player Settings.

###### GNU Analysis Settings

Check all the checkboxes in the GNU Analysis Settings and the Analysis Level to Grandmaster. The Skills and Luck Thresholds define how much will be exported and later shown in BG Roll Recall.

###### GNU Export Settings

In the GNU Export Settings uncheck following two and check all other export settings. Set Show at Most 5 Moves to five.

- Show Evaluation Parameters
- Show Rollout Parameters

###### GNU Display Options

In the GNU Display Options uncheck the following setting:

- Match Equity as MWC

and check the following two setting:

- GWC as Percentage
- MWC as Percentage

### Higher-Ply Batch Reevaluation

If the evaluation is too high during match play it takes forever (~13 seconds per position on a slow (my) computer).
You can reevaluate your mistakes in 4-ply checker-play and cube-decision evaluations with a little script called `batch_eval.py`.

The `batch_eval.py` script reads the `positions.txt` file and feeds it to GNU Backgammon's text command interface. 
The output is stored in `results.json` which can then be imported in Roll Recall.

Note: The Reevaluation process is still a work in progress and not tested very well on Linux and not at all on Windows.

- Create an Reevaluation folder to perform all the necessary actions.

- Download [batch_eval.py](https://github.com/modiholodri/backgammon-roll-recall/blob/main/batch_eval.py) and put it in the Reevaluation folder.

- Export the stored positions by clicking on **Export Positions** in the **Blunder Store** and selecting the Reevaluation folder.
**Export Positions** creates a `positions.txt` file containing one `PositionID:MatchID` pair per line.

On Linux run, in the Terminal use `python3 batch_eval.py`.

On Windows, use `python batch_eval.py`.
Specify `--gnubg /path/to/gnubg` if the executable is not named `gnubg` on your
PATH (for example, `--gnubg gnubg-cli.exe` on Windows).

- Import the stored reevaluations by clicking on **Import** in the **Blunder Store** and selecting `results.json` in the Reevaluation folder.
