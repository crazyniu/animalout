// 云存档：Play 游戏服务 v2 的「已保存的游戏」（Saved Games，docs/04 第 6 节）。v2 打开游戏时自动登录，没有登录按钮；
// 玩家没有 Play 游戏账号、没登上时什么也不做，这时还有系统的自动备份（AndroidManifest 的 allowBackup）。
// game.json 的 android.playGamesProjectId 空着时用 cloud/off 里的空实现、不带 SDK（app/build.gradle 的 GAME_CLOUD）。
//
// 整份存档存在一个叫 save 的存档槽里，进度（关卡）写进槽的 progressValue：
// - 两台设备各自改过、云端起冲突时，按 RESOLUTION_POLICY_HIGHEST_PROGRESS 留进度大的那份；
// - 上传前先看云端那份，比这次的好就不覆盖，把云端那份交给脚本（重装后刚开局写的第 1 关不会冲掉云端的进度）。
// 每次写存档都会叫一次 save，这里攒 10 秒再传一次；切到后台（onPause）马上传。
package com.cocos.game;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.PlayGamesSdk;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

final class GameCloud {
    private static final String TAG = "GameCloud";
    private static final String SLOT = "save";
    private static final long DEBOUNCE_MS = 10_000;
    private static final long RETRY_MS = 60_000;

    private static Activity activity;
    /** 查过登录了没有（查完之前来的上传先攒着） */
    private static boolean checked;
    private static boolean signedIn;
    /** 正在开存档槽（读或写），同一时间只做一件 */
    private static boolean busy;
    /** 等着上传的最新一份 */
    private static String pending;
    private static long pendingProgress;

    private static final Handler handler = new Handler(Looper.getMainLooper());
    private static final Runnable flushTask = GameCloud::flush;

    private GameCloud() {}

    /** AppActivity.onCreate 里调 */
    static void init(Activity act) {
        activity = act;
        PlayGamesSdk.initialize(act);
    }

    private static SnapshotsClient client() {
        return PlayGames.getSnapshotsClient(activity);
    }

    /** game.cloudload：等自动登录的结果，登上了就读云端那份交给脚本，再把攒着的上传传掉 */
    static void load() {
        PlayGames.getGamesSignInClient(activity).isAuthenticated().addOnCompleteListener(t -> {
            checked = true;
            signedIn = t.isSuccessful() && t.getResult().isAuthenticated();
            if (!signedIn) {
                Log.i(TAG, "没登上 Play 游戏，不用云存档");
                pending = null;
                return;
            }
            busy = true;
            client().open(SLOT, true, SnapshotsClient.RESOLUTION_POLICY_HIGHEST_PROGRESS).addOnCompleteListener(o -> {
                if (o.isSuccessful() && !o.getResult().isConflict()) {
                    Snapshot snap = o.getResult().getData();
                    sendContents(snap);
                    client().discardAndClose(snap).addOnCompleteListener(d -> done());
                } else {
                    Log.w(TAG, "读云存档失败", o.getException());
                    done();
                }
            });
        });
    }

    /** game.cloudsave：攒着，10 秒内没有新的再传 */
    static void save(String data, long progress) {
        if (data == null || data.isEmpty()) return;
        if (checked && !signedIn) return;
        pending = data;
        pendingProgress = progress;
        handler.removeCallbacks(flushTask);
        handler.postDelayed(flushTask, DEBOUNCE_MS);
    }

    /** 马上传攒着的那份（切到后台时 AppActivity.onPause 调） */
    static void flush() {
        handler.removeCallbacks(flushTask);
        if (!signedIn || busy || pending == null) return;
        final String data = pending;
        final long progress = pendingProgress;
        pending = null;
        busy = true;
        client().open(SLOT, true, SnapshotsClient.RESOLUTION_POLICY_HIGHEST_PROGRESS).addOnCompleteListener(o -> {
            if (!o.isSuccessful() || o.getResult().isConflict()) {
                Log.w(TAG, "开云存档失败，稍后再传", o.getException());
                requeue(data, progress);
                return;
            }
            Snapshot snap = o.getResult().getData();
            // 云端那份更好：不覆盖，交给脚本挑
            if (cloudBetter(snap, data, progress)) {
                sendContents(snap);
                client().discardAndClose(snap).addOnCompleteListener(d -> done());
                return;
            }
            if (!snap.getSnapshotContents().writeBytes(data.getBytes(StandardCharsets.UTF_8))) {
                client().discardAndClose(snap);
                requeue(data, progress);
                return;
            }
            SnapshotMetadataChange change = new SnapshotMetadataChange.Builder()
                    .setProgressValue(progress)
                    .setDescription("Level " + progress)
                    .build();
            client().commitAndClose(snap, change).addOnCompleteListener(c -> {
                if (c.isSuccessful()) done();
                else {
                    Log.w(TAG, "上传云存档失败，稍后再传", c.getException());
                    requeue(data, progress);
                }
            });
        });
    }

    /** 这次没传成：没有更新的一份等着就放回去，一分钟后再试 */
    private static void requeue(String data, long progress) {
        busy = false;
        if (pending == null) {
            pending = data;
            pendingProgress = progress;
        }
        handler.removeCallbacks(flushTask);
        handler.postDelayed(flushTask, RETRY_MS);
    }

    /** 一件做完：有攒着的就接着传 */
    private static void done() {
        busy = false;
        if (pending != null) {
            handler.removeCallbacks(flushTask);
            handler.postDelayed(flushTask, DEBOUNCE_MS);
        }
    }

    /**
     * 云端那份是不是比要传的这份好：关卡大的好（progressValue，没写过是 -1），关卡一样后存的好
     * （和脚本的 PlayerData.compareCloud 同一个规则；只比关卡的话，同一关时旧设备的旧档会冲掉后存的那份）
     */
    private static boolean cloudBetter(Snapshot snap, String data, long progress) {
        long cloud = snap.getMetadata().getProgressValue();
        if (cloud != progress) return cloud > progress;
        try {
            return savedAt(contents(snap)) > savedAt(data);
        } catch (IOException e) {
            Log.w(TAG, "读云存档内容失败", e);
            return false;
        }
    }

    /** 存档里记的存的时刻（毫秒）：读不出来算 0 */
    private static long savedAt(String text) {
        try {
            return text.isEmpty() ? 0 : new JSONObject(text).optLong("savedAt", 0);
        } catch (JSONException e) {
            return 0;
        }
    }

    private static String contents(Snapshot snap) throws IOException {
        byte[] bytes = snap.getSnapshotContents().readFully();
        return bytes == null ? "" : new String(bytes, StandardCharsets.UTF_8);
    }

    private static void sendContents(Snapshot snap) {
        try {
            String text = contents(snap);
            if (text.isEmpty()) return;
            JSONObject msg = new JSONObject();
            msg.put("data", text);
            GameBridge.send("game.cloud", msg.toString());
        } catch (IOException | JSONException e) {
            Log.w(TAG, "读云存档内容失败", e);
        }
    }
}
