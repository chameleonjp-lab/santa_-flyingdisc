# 窓割りサンタ

[窓割りサンタで遊ぶ](https://chameleonjp.com/santa_-flyingdisc/)

画面を操作するとBGMと効果音が鳴ります。「音 あり」「音 なし」は結果画面でも切り替えられ、設定はブラウザに保存されます。音源の取得や再生ができない場合も遊べます。

- BGM「Snow Swing」はこのゲーム用にSoundで生成した48秒のインスト曲です。ループ用に両端を調整し、MP3に変換しています。
- 効果音は `js/audio.js` でWeb Audioを使って合成します。

## 動作確認

静的HTTPサーバーでルートを配信してください。ブラウザテストはPlaywrightとChromium・WebKitがある環境で `node tests/sound.cjs` を実行します。オフライン環境では `index.html` と同じThree.js r160のファイルを環境変数 `THREE_PATH` に指定してください。

作品のPagesは使用しません。公開は `chameleonjp-home-pages` 側でマージ済みのコミットと配信対象のファイルを指定して行います。
