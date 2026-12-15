package com.staywise;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.staywise.service.RazorpayService;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class RazorpaySignatureTest {
 @Test void validatesKnownHmacAndRejectsTampering(){RazorpayService service=new RazorpayService(new ObjectMapper(),"","","");String signature="f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8";assertTrue(service.valid("key","The quick brown fox jumps over the lazy dog",signature));assertFalse(service.valid("key","tampered",signature));assertFalse(service.valid("key","The quick brown fox jumps over the lazy dog",null));}
}
