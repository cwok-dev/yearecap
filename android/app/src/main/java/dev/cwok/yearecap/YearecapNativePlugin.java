package dev.cwok.yearecap;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.TimeZone;

/**
 * 사진첩·저장·공유를 웹 화면에 이어 주는 플러그인.
 * 읽은 사진은 이 앱 프로세스 메모리에서만 쓰고, 어디에도 보내거나 파일로 남기지 않는다.
 * 공유용으로 잠깐 만드는 PNG 는 앱 캐시 폴더에 두었다가 cleanup() 으로 지운다.
 */
@CapacitorPlugin(
    name = "YearecapNative",
    permissions = {
        @Permission(alias = "photos", strings = { Manifest.permission.READ_MEDIA_IMAGES }),
        @Permission(alias = "photosLegacy", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_MEDIA_LOCATION })
    }
)
public class YearecapNativePlugin extends Plugin {

    // ───────── 권한
    private String photoAlias() {
        return Build.VERSION.SDK_INT >= 33 ? "photos" : "photosLegacy";
    }

    @PluginMethod
    public void requestPhotoAccess(PluginCall call) {
        if (getPermissionState(photoAlias()) == PermissionState.GRANTED
                && getPermissionState("location") == PermissionState.GRANTED) {
            resolveAccess(call);
            return;
        }
        requestPermissionForAliases(new String[] { photoAlias(), "location" }, call, "onPhotoPermission");
    }

    @PermissionCallback
    private void onPhotoPermission(PluginCall call) {
        resolveAccess(call);
    }

    // 권한을 묻지 않고 지금 상태만 알려 준다(설정에서 돌아왔을 때 쓴다)
    @PluginMethod
    public void photoAccess(PluginCall call) {
        resolveAccess(call);
    }

    // 이 앱의 설정 화면을 연다(사진 접근을 거부한 뒤 다시 허용할 때)
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    private void resolveAccess(PluginCall call) {
        JSObject r = new JSObject();
        boolean full = getPermissionState(photoAlias()) == PermissionState.GRANTED;
        // 안드로이드 14 이상에서 ‘선택한 사진만 허용’을 고르면 일부만 읽힌다
        boolean partial = !full && Build.VERSION.SDK_INT >= 34
                && getContext().checkSelfPermission("android.permission.READ_MEDIA_VISUAL_USER_SELECTED")
                    == android.content.pm.PackageManager.PERMISSION_GRANTED;
        r.put("photos", full ? "granted" : partial ? "partial" : "denied");
        r.put("location", getPermissionState("location") == PermissionState.GRANTED);
        call.resolve(r);
    }

    // ───────── 사진 목록: 한 해에 이 폰 카메라로 찍은 사진(날짜, 크기, 폴더, GPS)
    // cameraOnly(기본 true): DCIM 아래 카메라 폴더만. 스크린샷·화면 녹화·카톡·다운로드·AI 생성 그림은 뺀다.
    @PluginMethod
    public void listPhotos(PluginCall call) {
        int year = call.getInt("year", 2026);
        boolean withGps = call.getBoolean("gps", true);
        boolean cameraOnly = call.getBoolean("cameraOnly", true);
        long from = startOfYear(year);
        long to = startOfYear(year + 1);

        ContentResolver cr = getContext().getContentResolver();
        Uri collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String[] proj = {
            MediaStore.Images.Media._ID,
            MediaStore.Images.Media.DATE_TAKEN,
            MediaStore.Images.Media.DATE_ADDED,
            MediaStore.Images.Media.WIDTH,
            MediaStore.Images.Media.HEIGHT,
            MediaStore.Images.Media.BUCKET_DISPLAY_NAME,
            MediaStore.Images.Media.RELATIVE_PATH,
        };
        String sel;
        String[] args;
        if (cameraOnly) {
            // 카메라로 찍은 사진에는 찍은 시각(DATE_TAKEN)이 있다
            String rp = MediaStore.Images.Media.RELATIVE_PATH;
            sel = MediaStore.Images.Media.DATE_TAKEN + " >= ? AND " + MediaStore.Images.Media.DATE_TAKEN + " < ?"
                + " AND " + rp + " LIKE 'DCIM/%'"
                + " AND " + rp + " NOT LIKE '%screenshot%' AND " + rp + " NOT LIKE '%capture%'"
                + " AND " + rp + " NOT LIKE '%screen%record%'";
            args = new String[] { String.valueOf(from), String.valueOf(to) };
        } else {
            sel = "(" + MediaStore.Images.Media.DATE_TAKEN + " >= ? AND " + MediaStore.Images.Media.DATE_TAKEN + " < ?)"
                + " OR ((" + MediaStore.Images.Media.DATE_TAKEN + " IS NULL OR " + MediaStore.Images.Media.DATE_TAKEN + " = 0)"
                + " AND " + MediaStore.Images.Media.DATE_ADDED + " >= ? AND " + MediaStore.Images.Media.DATE_ADDED + " < ?)";
            args = new String[] { String.valueOf(from), String.valueOf(to), String.valueOf(from / 1000), String.valueOf(to / 1000) };
        }

        boolean canGps = withGps && getPermissionState("location") == PermissionState.GRANTED;
        JSArray out = new JSArray();
        try (Cursor c = cr.query(collection, proj, sel, args, MediaStore.Images.Media.DATE_TAKEN + " ASC")) {
            if (c == null) { call.reject("사진 목록을 읽지 못했습니다."); return; }
            int total = c.getCount();
            int i = 0;
            while (c.moveToNext()) {
                i++;
                long id = c.getLong(0);
                long taken = c.getLong(1);
                if (taken <= 0) taken = c.getLong(2) * 1000L;
                JSObject p = new JSObject();
                p.put("id", id);
                p.put("t", taken);
                p.put("w", c.getInt(3));
                p.put("h", c.getInt(4));
                p.put("b", c.getString(5));
                p.put("rp", c.getString(6));
                if (canGps) {
                    double[] ll = readLatLong(cr, ContentUris.withAppendedId(collection, id));
                    if (ll != null) { p.put("lat", ll[0]); p.put("lon", ll[1]); }
                }
                out.put(p);
                if (i % 100 == 0) {
                    JSObject ev = new JSObject();
                    ev.put("done", i);
                    ev.put("total", total);
                    notifyListeners("listProgress", ev);
                }
            }
        } catch (Exception e) {
            call.reject("사진 목록을 읽지 못했습니다: " + e.getMessage());
            return;
        }
        JSObject r = new JSObject();
        r.put("photos", out);
        call.resolve(r);
    }

    private double[] readLatLong(ContentResolver cr, Uri uri) {
        try {
            Uri original = MediaStore.setRequireOriginal(uri);
            try (InputStream in = cr.openInputStream(original)) {
                if (in == null) return null;
                ExifInterface ex = new ExifInterface(in);
                float[] ll = new float[2];
                if (ex.getLatLong(ll) && (ll[0] != 0f || ll[1] != 0f)) return new double[] { ll[0], ll[1] };
            }
        } catch (Exception ignored) { }
        return null;
    }

    private static long startOfYear(int year) {
        Calendar cal = Calendar.getInstance(TimeZone.getDefault());
        cal.clear();
        cal.set(year, Calendar.JANUARY, 1, 0, 0, 0);
        return cal.getTimeInMillis();
    }

    // ───────── 작은 사진(분류용 224, 카드용 1080). JPEG base64 로 돌려준다.
    @PluginMethod
    public void thumbnail(PluginCall call) {
        // JS 숫자는 크기에 따라 Integer 로도 들어온다(getLong 은 Long 만 받아 null 이 된다)
        Object rawId = call.getData().opt("id");
        if (!(rawId instanceof Number)) { call.reject("id 가 없습니다."); return; }
        long id = ((Number) rawId).longValue();
        int size = call.getInt("size", 512);
        try {
            Uri uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
            Bitmap bmp = getContext().getContentResolver().loadThumbnail(uri, new Size(size, size), null);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, size > 600 ? 90 : 85, bos);
            bmp.recycle();
            JSObject r = new JSObject();
            r.put("data", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP));
            call.resolve(r);
        } catch (Exception e) {
            call.reject("사진을 열지 못했습니다: " + e.getMessage());
        }
    }

    // ───────── 카드 저장(갤러리 Pictures/yearecap)
    @PluginMethod
    public void saveImages(PluginCall call) {
        try {
            JSONArray images = call.getArray("images");
            ContentResolver cr = getContext().getContentResolver();
            int saved = 0;
            for (int i = 0; i < images.length(); i++) {
                JSONObject img = images.getJSONObject(i);
                byte[] bytes = Base64.decode(img.getString("data"), Base64.DEFAULT);
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.DISPLAY_NAME, img.getString("name"));
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/yearecap");
                v.put(MediaStore.Images.Media.IS_PENDING, 1);
                Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) continue;
                try (OutputStream os = cr.openOutputStream(uri)) { if (os != null) os.write(bytes); }
                v.clear();
                v.put(MediaStore.Images.Media.IS_PENDING, 0);
                cr.update(uri, v, null, null);
                saved++;
            }
            JSObject r = new JSObject();
            r.put("saved", saved);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("저장하지 못했습니다: " + e.getMessage());
        }
    }

    // ───────── 공유(인스타그램 등). 캐시에 잠깐 쓰고 cleanup() 으로 지운다.
    @PluginMethod
    public void shareImages(PluginCall call) {
        try {
            JSONArray images = call.getArray("images");
            File dir = new File(getContext().getCacheDir(), "share");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("캐시 폴더를 만들지 못했습니다.");
            ArrayList<Uri> uris = new ArrayList<>();
            for (int i = 0; i < images.length(); i++) {
                JSONObject img = images.getJSONObject(i);
                File f = new File(dir, img.getString("name"));
                try (FileOutputStream fos = new FileOutputStream(f)) {
                    fos.write(Base64.decode(img.getString("data"), Base64.DEFAULT));
                }
                uris.add(FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f));
            }
            Intent send = new Intent(uris.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND);
            send.setType("image/png");
            if (uris.size() > 1) send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            else send.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "카드 공유");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("공유하지 못했습니다: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cleanup(PluginCall call) {
        deleteRecursive(new File(getContext().getCacheDir(), "share"));
        call.resolve();
    }

    private void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteRecursive(k);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }
}
