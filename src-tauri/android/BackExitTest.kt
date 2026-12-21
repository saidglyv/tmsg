package com.saidglyv.tmsg

import com.saidglyv.tmsg.BackExit.Action
import org.junit.Assert.assertEquals
import org.junit.Test

class BackExitTest {
    @Test fun onlyConsecutiveRootPressesConfirmExit() {
        val back = BackExit()
        assertEquals(Action.PROMPT, back.next(false, true, 100))
        assertEquals(Action.HANDLED, back.next(true, true, 200))
        assertEquals(Action.PROMPT, back.next(false, true, 300))
        assertEquals(Action.LEAVE, back.next(false, true, 2500))
        assertEquals(Action.PROMPT, back.next(false, true, 2600))
    }

    @Test fun expiredPromptAndDisabledGuard() {
        val back = BackExit()
        assertEquals(Action.PROMPT, back.next(false, true, 20000))
        assertEquals(Action.PROMPT, back.next(false, true, 22201))
        assertEquals(Action.HANDLED, back.next(true, false, 22202))
        assertEquals(Action.LEAVE, back.next(false, false, 22203))
    }
}
