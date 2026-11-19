-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `newbgs`
--

DROP TABLE IF EXISTS `newbgs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `newbgs` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `unqbag` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `bagtag` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `paxnme` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `flgtno` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Flight number',
  `flgtdt` date NOT NULL COMMENT 'Flight Date',
  `paxdsn` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `bsttim` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `paxseq` int NOT NULL,
  `flgtrm` bigint unsigned DEFAULT NULL,
  `flgtyp` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `intime` timestamp NOT NULL,
  `termnl` bigint unsigned DEFAULT NULL,
  `locatn` bigint unsigned DEFAULT NULL,
  `etdres` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `isrush` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `comail` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `notify` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `hndovr` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'handover to',
  `hndpic` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'handover pic',
  `stkrid` bigint DEFAULT NULL COMMENT 'sticker uniqid',
  `stickr` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'sticker used',
  `clrdoc` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'clear documents',
  `clrrem` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'clear remarks',
  `susitm` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'suspected item',
  `forvrc` tinyint DEFAULT NULL COMMENT '0=>no,1=>yes',
  `cnftrt` tinyint DEFAULT NULL COMMENT '0=>no,1=>yes',
  `clkimg` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'phychk images',
  `chkrem` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'check remarks',
  `descsn` tinyint DEFAULT NULL COMMENT '0=>clear,1=>phychk',
  `scanby` bigint unsigned NOT NULL DEFAULT '1',
  `status` tinyint unsigned NOT NULL DEFAULT '0',
  `frmnme` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'form triggered from',
  `remark` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'remarks',
  `cretby` bigint unsigned NOT NULL DEFAULT '1',
  `mdfyby` bigint unsigned NOT NULL DEFAULT '1',
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`uniqid`),
  UNIQUE KEY `newbgs_unqbag_unique` (`unqbag`),
  KEY `newbgs_cretby_foreign` (`cretby`),
  KEY `newbgs_scanby_foreign` (`scanby`),
  KEY `newbgs_mdfyby_foreign` (`mdfyby`),
  KEY `newbgs_locatn_foreign` (`locatn`),
  KEY `newbgs_termnl_foreign` (`termnl`),
  CONSTRAINT `newbgs_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `newbgs_locatn_foreign` FOREIGN KEY (`locatn`) REFERENCES `lcntab` (`uniqid`),
  CONSTRAINT `newbgs_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `newbgs_scanby_foreign` FOREIGN KEY (`scanby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `newbgs_termnl_foreign` FOREIGN KEY (`termnl`) REFERENCES `termnl` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=1573331 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:19:53
