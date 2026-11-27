package com.koodu.farm;

import java.security.GeneralSecurityException;
import java.util.Arrays;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

final class PasscodeDerivation {
    static boolean valid(String pin) { return pin != null && pin.matches("[0-9]{6}"); }

    static byte[] derive(char[] pin, byte[] salt, String algorithm, int iterations) throws GeneralSecurityException {
        PBEKeySpec spec = new PBEKeySpec(pin, salt, iterations, 256);
        try { return SecretKeyFactory.getInstance(algorithm).generateSecret(spec).getEncoded(); }
        finally { spec.clearPassword(); Arrays.fill(pin, '\0'); }
    }
}
