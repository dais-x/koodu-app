package com.koodu.farm;

import org.junit.Test;
import static org.junit.Assert.*;
import java.security.MessageDigest;
import java.util.Arrays;

public class AppLockSecurityTest {
    @Test public void passcodeRequiresSixAsciiDigitsIncludingLeadingZeroes() {
        assertTrue(PasscodeDerivation.valid("012345"));
        for (String value : new String[] { "", "12345", "1234567", "12345a", " 123456", "１２３４５６" }) {
            assertFalse(PasscodeDerivation.valid(value));
        }
        assertFalse(PasscodeDerivation.valid(null));
    }

    @Test public void slowDerivationDependsOnThePasscodeAndSaltAndWipesInput() throws Exception {
        byte[] salt = new byte[32]; Arrays.fill(salt, (byte) 7);
        char[] input = "012345".toCharArray();
        byte[] expected = PasscodeDerivation.derive(input, salt, "PBKDF2WithHmacSHA256", 600_000);
        assertArrayEquals(new char[6], input);
        assertEquals(32, expected.length);
        assertTrue(MessageDigest.isEqual(expected, PasscodeDerivation.derive("012345".toCharArray(), salt, "PBKDF2WithHmacSHA256", 600_000)));
        assertFalse(MessageDigest.isEqual(expected, PasscodeDerivation.derive("012346".toCharArray(), salt, "PBKDF2WithHmacSHA256", 600_000)));
        salt[0]++;
        assertFalse(MessageDigest.isEqual(expected, PasscodeDerivation.derive("012345".toCharArray(), salt, "PBKDF2WithHmacSHA256", 600_000)));
    }

    @Test public void android24FallbackCanDeriveAndWipeThePasscode() throws Exception {
        char[] input = "654321".toCharArray();
        assertEquals(32, PasscodeDerivation.derive(input, new byte[32], "PBKDF2WithHmacSHA1", 1_300_000).length);
        assertArrayEquals(new char[6], input);
    }

    @Test public void failedAttemptsEscalateAfterFiveAndAreCapped() {
        for (int failures = 0; failures < 5; failures++) assertEquals(0, LockAttemptPolicy.delayMillis(failures));
        assertEquals(30_000, LockAttemptPolicy.delayMillis(5));
        assertEquals(60_000, LockAttemptPolicy.delayMillis(6));
        assertEquals(120_000, LockAttemptPolicy.delayMillis(7));
        assertEquals(240_000, LockAttemptPolicy.delayMillis(8));
        assertEquals(300_000, LockAttemptPolicy.delayMillis(9));
        assertEquals(300_000, LockAttemptPolicy.delayMillis(30));
    }
}
