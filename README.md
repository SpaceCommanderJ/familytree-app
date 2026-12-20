# Family Tree

![The app showing three generations of a made-up family, with lines between relatives and colored groups](docs/screenshot.png)

Build a picture of your family in your web browser, with photos, birthdays, fun facts, and lines showing how everyone is related. The app runs on your own computer, and your tree stays there.

## Download

1. Install [Node.js](https://nodejs.org) (choose the LTS version). The app needs it to run.
2. At the top of this GitHub page, click the green **Code** button, then **Download ZIP**.
3. Unzip the file. On Windows, right-click it and choose **Extract All**.

## Start the app

**Windows:** Open the unzipped folder and double-click **Start Family Tree**. If Windows warns you about the file, click **More info**, then **Run anyway**.

**Mac or Linux:** Open a terminal in the unzipped folder and run:

```
npm ci
npm run dev -- --open
```

You only need `npm ci` the first time.

The first start needs the internet and may take a little while. The app then opens in your browser at <http://localhost:5173>. Keep the black window (or terminal) open while you use the app, and close it when you're finished.

## Use the app

The first time, you can start a new tree, open a saved one, or look at an example family.

- **Add someone:** Click **Add Person**, then fill in their details in the side panel.
- **Connect two people:** Point to someone, drag the round link button that appears onto another person, and choose how they're related.
- **Change or remove a connection:** Click the line between two people.
- **Edit someone:** Click them. You can add a photo, a birthday, what you call them, and more.
- **Move someone:** Drag them.
- **Make a group:** Click **Add Group**, then click the group's name to choose who is in it.
- **See how everyone is related to you:** Click **Who am I?** and choose yourself.
- **Change how the tree looks:** Click **View** to change colors, labels, and line styles.
- **Fix a mistake:** Click **Undo**.

## Save your tree

The app remembers your tree automatically, but only in the browser you're using. Clearing that browser's data can erase it.

To keep a backup or move your tree to another computer, click **Save**. This puts a `.json` file in your Downloads folder. Click **Open** to load it again.

That file contains everything you've entered, including photos, so be careful where you share it.
